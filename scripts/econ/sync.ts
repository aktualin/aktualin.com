import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client";
import {
  BASE_CURRENCY,
  QUOTE_CURRENCY,
  fetchUsdIdrMarketRates,
  toIsoDate,
} from "../../src/lib/economy/providers";
import { isDroppedConnection } from "../../src/lib/db-retry";

// `npm run econ:sync -- --years 5`
//
// Idempotent by design: every observation is upserted against the unique
// (base, quote, rateType, date) key, so running the script twice leaves the
// same number of rows. No rate is ever generated locally.

function parseYears(argv: string[]): number {
  let raw: string | undefined;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--years" || arg === "-y") {
      raw = argv[index + 1];
      index += 1;
    } else if (arg.startsWith("--years=")) {
      raw = arg.slice("--years=".length);
    }
  }

  const parsed = raw === undefined ? 5 : Number(raw);
  if (!Number.isFinite(parsed) || parsed < 1) {
    throw new Error(`Nilai --years tidak valid: ${raw}. Gunakan angka 1–10.`);
  }
  return Math.min(10, Math.trunc(parsed));
}

function asDatabaseDate(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00.000Z`);
}

async function main() {
  const years = parseYears(process.argv.slice(2));
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
  const prisma = new PrismaClient({ adapter });

  try {
    const before = await prisma.exchangeRate.count();
    console.log(`[economy] Mengambil kurs ${BASE_CURRENCY}/${QUOTE_CURRENCY} ${years} tahun...`);

    const points = await fetchUsdIdrMarketRates({ years });
    if (points.length === 0) {
      throw new Error("Tidak ada data kurs yang bisa disimpan.");
    }

    console.log(
      `[economy] ${points.length} observasi diterima (${points[0].date} s.d. ${points[points.length - 1].date}).`,
    );

    let processed = 0;
    for (const point of points) {
      const date = asDatabaseDate(point.date);
      // A dropped pooler socket is transient; an upsert is idempotent, so it is
      // safe to retry (unlike an arbitrary write, which db-retry surfaces).
      for (let attempt = 1; ; attempt += 1) {
        try {
          await prisma.exchangeRate.upsert({
            where: {
              base_quote_rateType_date: {
                base: BASE_CURRENCY,
                quote: QUOTE_CURRENCY,
                rateType: point.rateType,
                date,
              },
            },
            create: {
              base: BASE_CURRENCY,
              quote: QUOTE_CURRENCY,
              rate: point.rate,
              rateType: point.rateType,
              provider: point.provider,
              sourceUrl: point.sourceUrl,
              date,
            },
            update: {
              rate: point.rate,
              provider: point.provider,
              sourceUrl: point.sourceUrl,
            },
          });
          break;
        } catch (error) {
          if (!isDroppedConnection(error) || attempt >= 3) throw error;
          console.warn(
            `[economy] Koneksi terputus saat menyimpan ${point.date}; mencoba ulang (${attempt}/3)...`,
          );
          await new Promise((resolve) => setTimeout(resolve, 300 * attempt));
        }
      }

      processed += 1;
      if (processed % 250 === 0) {
        console.log(`[economy] ${processed}/${points.length} tanggal diproses...`);
      }
    }

    const after = await prisma.exchangeRate.count();
    const [bounds, providers] = await Promise.all([
      prisma.exchangeRate.aggregate({
        where: { base: BASE_CURRENCY, quote: QUOTE_CURRENCY, rateType: "MARKET" },
        _min: { date: true },
        _max: { date: true },
      }),
      prisma.exchangeRate.findMany({
        where: { base: BASE_CURRENCY, quote: QUOTE_CURRENCY, rateType: "MARKET" },
        distinct: ["provider"],
        select: { provider: true },
      }),
    ]);

    console.log("[economy] Selesai.");
    console.log(`  diproses       : ${processed}`);
    console.log(`  baris sebelum  : ${before}`);
    console.log(`  baris sesudah  : ${after}`);
    console.log(`  rentang tanggal: ${bounds._min.date ? toIsoDate(bounds._min.date) : "-"} s.d. ${bounds._max.date ? toIsoDate(bounds._max.date) : "-"}`);
    console.log(`  sumber         : ${providers.map((row) => row.provider).join(", ") || "-"}`);

    if (years >= 5 && after < 1_000) {
      throw new Error(
        `Verifikasi gagal: hanya ${after} baris ExchangeRate; histori 5 tahun seharusnya > 1.000 baris.`,
      );
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error("[economy] Gagal:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
