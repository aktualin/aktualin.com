import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client";
import { runIngest } from "../../src/lib/news/ingest";
import { NEWS_CATEGORY_SLUGS } from "../../src/lib/news/types";
import type { IngestOptions, IngestReport } from "../../src/lib/news/types";

function usage(): void {
  console.log(`Penggunaan: npm run news:ingest -- [opsi]

Opsi:
  --target <n>           Target total kandidat (default 900)
  --per-category <n>     Target per kategori (default target/9)
  --concurrency <n>      Paralelisme fetch feed (default 8)
  --window <auto|24|72|168>
                         Jendela freshness; auto = 24h → 72h → 7d (default auto)
  --max-window <jam>     Batas maksimum jendela (default 168)
  --og-images <n>        Maksimum og:image lookup (default 60, 0 = matikan)
  --dry-run              Jalankan pipeline tanpa menulis database
  --help                 Tampilkan bantuan`);
}

function readNumber(argv: string[], index: number, flag: string): number {
  const raw = argv[index];
  const value = Number(raw);
  if (!raw || Number.isNaN(value)) {
    throw new Error(`${flag} membutuhkan angka, diterima: ${raw ?? "(kosong)"}`);
  }
  return value;
}

function parseArgs(argv: string[]): IngestOptions {
  const options: IngestOptions = {};
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    switch (arg) {
      case "--target":
        options.target = readNumber(argv, ++index, arg);
        break;
      case "--per-category":
        options.perCategory = readNumber(argv, ++index, arg);
        break;
      case "--concurrency":
        options.concurrency = readNumber(argv, ++index, arg);
        break;
      case "--max-window":
        options.maxWindowHours = readNumber(argv, ++index, arg);
        break;
      case "--og-images":
        options.maxOgImageFetches = readNumber(argv, ++index, arg);
        break;
      case "--window": {
        const raw = argv[++index];
        if (raw === "auto") {
          options.windowHours = "auto";
        } else if (raw === "24" || raw === "72" || raw === "168") {
          options.windowHours = Number(raw) as 24 | 72 | 168;
        } else {
          throw new Error(`--window harus auto|24|72|168, diterima: ${raw ?? "(kosong)"}`);
        }
        break;
      }
      case "--dry-run":
        options.dryRun = true;
        break;
      case "--help":
      case "-h":
        usage();
        process.exit(0);
        break;
      default:
        if (arg.startsWith("--")) throw new Error(`Opsi tidak dikenal: ${arg}`);
    }
  }
  return options;
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms} ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;
  const minutes = Math.floor(ms / 60_000);
  const seconds = Math.round((ms % 60_000) / 1000);
  return `${minutes}m ${seconds}s`;
}

function printReport(report: IngestReport): void {
  const failed = report.feedResults.filter((result) => !result.ok);
  const slowest = [...report.feedResults]
    .sort((a, b) => b.durationMs - a.durationMs)
    .slice(0, 3);

  console.log("\n=== Ringkasan ingest ===");
  console.log(`Durasi            : ${formatDuration(report.durationMs)}`);
  console.log(`Feed              : ${report.feedsSucceeded}/${report.sourcesConfigured} sukses`);
  console.log(`Item mentah       : ${report.rawItems}`);
  console.log(`Item valid        : ${report.validItems}`);
  console.log(`Dibuang           : ${report.discardedItems}`);
  console.log(`Klaster unik      : ${report.clusters}`);
  console.log(`Digabung dedupe   : ${report.mergedItems}`);
  console.log(`Kandidat terpilih : ${report.selectedCandidates}`);

  console.log("\nKandidat per kategori (run ini):");
  for (const slug of NEWS_CATEGORY_SLUGS) {
    const window = report.windowHoursByCategory[slug];
    const count = report.perCategory[slug] ?? 0;
    console.log(
      `  ${slug.padEnd(14)} ${String(count).padStart(4)}` +
        (window ? `  (jendela ${window} jam)` : ""),
    );
  }

  console.log("\nDatabase:");
  console.log(`  NewsSource di-upsert       : ${report.database.sourcesUpserted}`);
  console.log(`  NewsCandidate di-upsert    : ${report.database.candidatesUpserted}`);
  console.log(`  CandidateSource dibuat    : ${report.database.candidateSourcesUpserted}`);
  console.log(`  Klaster lama digabung      : ${report.database.staleClustersMerged}`);
  console.log(`  Total kandidat di database : ${report.database.totalCandidates}`);
  if (report.database.totalCandidates > 0) {
    console.log("  Sebaran database:");
    for (const slug of NEWS_CATEGORY_SLUGS) {
      console.log(
        `    ${slug.padEnd(14)} ${String(report.database.perCategory[slug] ?? 0).padStart(4)}`,
      );
    }
  }

  console.log("\nGoogle Trends:");
  console.log(`  status : ${report.trends.available ? "tersedia" : "tidak tersedia"}`);
  console.log(`  catatan: ${report.trends.note}`);
  console.log(`  og:image tambahan: ${report.ogImagesFetched}`);

  if (slowest.length > 0) {
    console.log("\nFeed paling lambat:");
    for (const result of slowest) {
      console.log(
        `  ${result.source.slug.padEnd(24)} ${String(result.durationMs).padStart(5)} ms  ${result.itemCount} item`,
      );
    }
  }

  if (failed.length > 0) {
    console.log(`\nFeed gagal (${failed.length}):`);
    for (const result of failed) {
      console.log(`  ${result.source.slug.padEnd(24)} ${result.error ?? "tidak ada item"}`);
    }
  }

  if (report.notes.length > 0) {
    console.log("\nCatatan:");
    for (const note of report.notes) console.log(`  - ${note}`);
  }
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
  const prisma = new PrismaClient({ adapter });

  try {
    const report = await runIngest(prisma, {
      ...options,
      onProgress: (message) => console.log(`[ingest] ${message}`),
    });
    printReport(report);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error("Ingest gagal:", error instanceof Error ? error.stack ?? error.message : error);
  process.exitCode = 1;
});
