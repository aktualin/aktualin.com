// External providers for the USD/IDR market rate.
//
// Two sources are used, because neither covers everything on its own:
//   • Frankfurter (ECB reference data) provides a free daily history.
//   • open.er-api.com provides a same-day snapshot.
//
// Both are recorded with rateType "MARKET" and their own provider/sourceUrl so
// the dashboard can show where every number came from. Nothing is invented: a
// failed request yields an error, never a fallback rate.

import type { ExchangeRatePoint } from "./types";

export const BASE_CURRENCY = "USD";
export const QUOTE_CURRENCY = "IDR";
export const MARKET_RATE_TYPE = "MARKET";

const DAY_MS = 86_400_000;
const CHUNK_DAYS = 365;
const REQUEST_TIMEOUT_MS = 20_000;
const MAX_ATTEMPTS = 3;

const FRANKFURTER_ENDPOINT = "https://api.frankfurter.dev/v1";
const OPEN_ER_API_ENDPOINT = "https://open.er-api.com/v6/latest/USD";

const FRANKFURTER_PROVIDER = "Frankfurter";
const OPEN_ER_API_PROVIDER = "open.er-api.com";

type FrankfurterResponse = {
  base?: string;
  start_date?: string;
  end_date?: string;
  rates?: Record<string, Record<string, unknown>>;
};

type OpenErApiResponse = {
  result?: string;
  base_code?: string;
  time_last_update_unix?: number;
  time_last_update_utc?: string;
  rates?: Record<string, unknown>;
};

function utcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

export function toIsoDate(date: Date): string {
  return utcDay(date).toISOString().slice(0, 10);
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

function parseIsoDate(iso: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const parsed = new Date(`${iso}T00:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function isPositiveRate(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

/** Fetch and validate JSON with a hard timeout plus a short retry budget. */
async function fetchJson<T>(url: string, label: string): Promise<T> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        cache: "no-store",
      });

      if (!response.ok) {
        const body = await response.text().catch(() => "");
        throw new Error(
          `${label} menolak permintaan (HTTP ${response.status})${body ? `: ${body.slice(0, 160)}` : ""}`,
        );
      }

      return (await response.json()) as T;
    } catch (error) {
      lastError = error;
      if (attempt < MAX_ATTEMPTS) {
        await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error(`${label} gagal setelah ${MAX_ATTEMPTS} percobaan.`);
}

/**
 * Daily USD/IDR history from Frankfurter, split into 365-day chunks so a
 * multi-year request stays inside the API's range limits.
 *
 * A failed chunk is skipped with a warning; the caller still receives every
 * date that did load. If no chunk succeeds, the function throws.
 */
export async function fetchFrankfurterHistory({
  start,
  end,
}: {
  start: Date;
  end: Date;
}): Promise<ExchangeRatePoint[]> {
  const rangeStart = utcDay(start);
  const rangeEnd = utcDay(end);
  if (rangeStart.getTime() > rangeEnd.getTime()) return [];

  const points = new Map<string, ExchangeRatePoint>();
  const failures: string[] = [];
  let chunkCount = 0;

  for (
    let cursor = rangeStart;
    cursor.getTime() <= rangeEnd.getTime();
    cursor = addDays(cursor, CHUNK_DAYS)
  ) {
    chunkCount += 1;
    const chunkEnd = addDays(cursor, CHUNK_DAYS - 1);
    const cappedEnd = chunkEnd.getTime() > rangeEnd.getTime() ? rangeEnd : chunkEnd;
    const startIso = toIsoDate(cursor);
    const endIso = toIsoDate(cappedEnd);
    const url = `${FRANKFURTER_ENDPOINT}/${startIso}..${endIso}?base=${BASE_CURRENCY}&symbols=${QUOTE_CURRENCY}`;

    try {
      const payload = await fetchJson<FrankfurterResponse>(url, "Frankfurter");
      const rates = payload.rates ?? {};

      for (const [dateIso, rateMap] of Object.entries(rates)) {
        const parsedDate = parseIsoDate(dateIso);
        const rate = rateMap?.[QUOTE_CURRENCY];
        if (!parsedDate || !isPositiveRate(rate)) continue;
        points.set(dateIso, {
          date: dateIso,
          rate,
          provider: FRANKFURTER_PROVIDER,
          rateType: MARKET_RATE_TYPE,
          sourceUrl: url,
        });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      failures.push(`${startIso}..${endIso}: ${message}`);
      console.warn(`[economy] Lewati potongan ${startIso}..${endIso} — ${message}`);
    }
  }

  if (points.size === 0) {
    throw new Error(
      `Frankfurter tidak mengembalikan data kurs untuk ${toIsoDate(rangeStart)}..${toIsoDate(rangeEnd)}. ` +
        (failures[0] ?? "Tidak ada respons yang valid."),
    );
  }

  if (failures.length > 0) {
    console.warn(
      `[economy] ${failures.length} dari ${chunkCount} potongan Frankfurter gagal; data yang berhasil tetap dipakai.`,
    );
  }

  return [...points.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** Latest USD/IDR snapshot from open.er-api.com. */
export async function fetchLatestMarketRate(): Promise<ExchangeRatePoint> {
  const payload = await fetchJson<OpenErApiResponse>(OPEN_ER_API_ENDPOINT, "open.er-api.com");

  if (payload.result !== "success") {
    throw new Error(`open.er-api.com mengembalikan status "${payload.result ?? "tidak dikenal"}".`);
  }
  if (payload.base_code && payload.base_code !== BASE_CURRENCY) {
    throw new Error(`open.er-api.com mengembalikan basis ${payload.base_code}, bukan ${BASE_CURRENCY}.`);
  }

  const rate = payload.rates?.[QUOTE_CURRENCY];
  if (!isPositiveRate(rate)) {
    throw new Error("open.er-api.com tidak menyertakan kurs IDR yang valid.");
  }

  const updated = payload.time_last_update_unix
    ? new Date(payload.time_last_update_unix * 1000)
    : payload.time_last_update_utc
      ? new Date(payload.time_last_update_utc)
      : new Date();
  const dateIso = Number.isNaN(updated.getTime()) ? toIsoDate(new Date()) : toIsoDate(updated);

  return {
    date: dateIso,
    rate,
    provider: OPEN_ER_API_PROVIDER,
    rateType: MARKET_RATE_TYPE,
    sourceUrl: OPEN_ER_API_ENDPOINT,
  };
}

/** Both sources merged by date; a same-day snapshot wins over history. */
export async function fetchUsdIdrMarketRates({
  years,
}: {
  years: number;
}): Promise<ExchangeRatePoint[]> {
  const end = utcDay(new Date());
  const start = new Date(
    Date.UTC(end.getUTCFullYear() - years, end.getUTCMonth(), end.getUTCDate()),
  );

  const [history, latest] = await Promise.all([
    fetchFrankfurterHistory({ start, end }),
    fetchLatestMarketRate().catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(`[economy] Kurs terbaru tidak tersedia — ${message}`);
      return null;
    }),
  ]);

  const byDate = new Map<string, ExchangeRatePoint>();
  for (const point of history) byDate.set(point.date, point);
  if (latest) byDate.set(latest.date, latest);

  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}
