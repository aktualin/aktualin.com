"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/dal";
import { prisma } from "@/lib/prisma";
import {
  BASE_CURRENCY,
  QUOTE_CURRENCY,
  fetchUsdIdrMarketRates,
} from "@/lib/economy/providers";

export interface EkonomiActionResult {
  ok: boolean;
  message: string;
}

function required(formData: FormData, name: string): string {
  const value = String(formData.get(name) ?? "").trim();
  if (!value) throw new Error(`Kolom ${name} wajib diisi.`);
  return value;
}

/** Manual official indicator entry (BPS/BI/etc.), keyed by (key, asOf). */
export async function upsertIndicatorAction(
  _previous: EkonomiActionResult | null,
  formData: FormData,
): Promise<EkonomiActionResult> {
  await requireRole("ADMIN");
  try {
    const key = required(formData, "key").toLowerCase().replace(/\s+/g, "_");
    const label = required(formData, "label");
    const valueRaw = Number(String(formData.get("value") ?? "").replace(",", "."));
    if (!Number.isFinite(valueRaw)) throw new Error("Nilai indikator harus angka.");
    const asOfRaw = required(formData, "asOf");
    const asOf = new Date(`${asOfRaw}T00:00:00.000Z`);
    if (Number.isNaN(asOf.getTime())) throw new Error("Tanggal (asOf) tidak valid.");

    const period = String(formData.get("period") ?? "").trim() || null;
    const unit = String(formData.get("unit") ?? "").trim() || "%";
    const sourceName = required(formData, "sourceName");
    const sourceUrl = String(formData.get("sourceUrl") ?? "").trim() || null;
    const notes = String(formData.get("notes") ?? "").trim() || null;

    await prisma.economicIndicator.upsert({
      where: { key_asOf: { key, asOf } },
      create: { key, label, value: valueRaw, unit, period, asOf, sourceName, sourceUrl, notes },
      update: { label, value: valueRaw, unit, period, sourceName, sourceUrl, notes },
    });

    revalidatePath("/admin/ekonomi");
    return { ok: true, message: `Indikator "${label}" tersimpan untuk ${asOfRaw}.` };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : "Indikator gagal disimpan.",
    };
  }
}

export async function deleteIndicatorAction(id: string): Promise<EkonomiActionResult> {
  await requireRole("ADMIN");
  await prisma.economicIndicator.delete({ where: { id } });
  revalidatePath("/admin/ekonomi");
  return { ok: true, message: "Indikator dihapus." };
}

/**
 * Refresh the last year of USD/IDR history from Frankfurter + open.er-api.
 * The full 5-year backfill stays a CLI job (`npm run econ:sync -- --years 5`)
 * because a Server Action must finish inside the platform timeout.
 */
export async function refreshExchangeRatesAction(): Promise<EkonomiActionResult> {
  await requireRole("ADMIN");
  try {
    const yearsRaw = 1;
    const points = await fetchUsdIdrMarketRates({ years: yearsRaw });
    if (points.length === 0) throw new Error("Sumber kurs tidak mengembalikan data.");
    for (const point of points) {
      await prisma.exchangeRate.upsert({
        where: {
          base_quote_rateType_date: {
            base: BASE_CURRENCY,
            quote: QUOTE_CURRENCY,
            rateType: point.rateType,
            date: new Date(`${point.date}T00:00:00.000Z`),
          },
        },
        create: {
          base: BASE_CURRENCY,
          quote: QUOTE_CURRENCY,
          rate: point.rate,
          rateType: point.rateType,
          provider: point.provider,
          sourceUrl: point.sourceUrl,
          date: new Date(`${point.date}T00:00:00.000Z`),
        },
        update: {
          rate: point.rate,
          provider: point.provider,
          sourceUrl: point.sourceUrl,
        },
      });
    }
    revalidatePath("/admin/ekonomi");
    return {
      ok: true,
      message: `${points.length} observasi kurs tersinkron (${points[0].date} s.d. ${points[points.length - 1].date}).`,
    };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : "Sinkronisasi kurs gagal.",
    };
  }
}
