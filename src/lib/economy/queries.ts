// Server-side queries for the economy dashboard and API.
//
// All numbers come from the ExchangeRate / EconomicIndicator tables. When a
// table is empty the helpers return null/[] so the UI can show an honest
// "data belum tersedia" state instead of a placeholder rate.

import { prisma } from "@/lib/prisma";
import {
  BASE_CURRENCY,
  QUOTE_CURRENCY,
  MARKET_RATE_TYPE,
  toIsoDate,
} from "./providers";
import {
  ECONOMY_RANGES,
  EMPTY_RANGE_STATS,
  type EconomyChanges,
  type EconomyDashboardData,
  type EconomyData,
  type EconomyRange,
  type EconomyRangeStats,
  type EconomySource,
  type ExchangeRateChange,
  type ExchangeRatePoint,
  type IndicatorSnapshot,
} from "./types";

const DAY_MS = 86_400_000;
const HISTORY_DAYS = 1825;

const CHANGE_OFFSETS = {
  daily: 1,
  weekly: 7,
  monthly: 30,
  yearly: 365,
} as const;

// Preferred card order; any extra keys from the database follow alphabetically.
const INDICATOR_ORDER = [
  "bi_rate",
  "inflation_yoy",
  "fx_reserves",
  "gdp",
  "ihsg",
  "gold",
  "oil",
] as const;

type ExchangeRateRow = {
  date: Date;
  rate: number;
  rateType: string;
  provider: string;
  sourceUrl: string | null;
};

type IndicatorRow = {
  key: string;
  label: string;
  value: number;
  unit: string;
  period: string | null;
  asOf: Date;
  sourceName: string;
  sourceUrl: string | null;
  notes: string | null;
};

function utcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

function toPoint(row: ExchangeRateRow): ExchangeRatePoint {
  return {
    date: toIsoDate(row.date),
    rate: row.rate,
    provider: row.provider,
    rateType: row.rateType,
    sourceUrl: row.sourceUrl,
  };
}

function toIndicator(row: IndicatorRow): IndicatorSnapshot {
  return {
    key: row.key,
    label: row.label,
    value: row.value,
    unit: row.unit,
    period: row.period,
    asOf: toIsoDate(row.asOf),
    sourceName: row.sourceName,
    sourceUrl: row.sourceUrl,
    notes: row.notes,
  };
}

/** Latest observation at or before `targetIso` (handles weekend gaps). */
function findOnOrBefore(points: ExchangeRatePoint[], targetIso: string): ExchangeRatePoint | null {
  for (let index = points.length - 1; index >= 0; index -= 1) {
    if (points[index].date <= targetIso) return points[index];
  }
  return null;
}

function rateChange(
  latest: ExchangeRatePoint,
  reference: ExchangeRatePoint | null,
): ExchangeRateChange | null {
  if (!reference || reference.rate <= 0) return null;
  const absolute = latest.rate - reference.rate;
  return {
    absolute,
    percent: (absolute / reference.rate) * 100,
    fromDate: reference.date,
    fromRate: reference.rate,
    toDate: latest.date,
    toRate: latest.rate,
  };
}

export function buildChanges(points: ExchangeRatePoint[]): EconomyChanges {
  const latest = points.at(-1) ?? null;
  if (!latest) {
    return { daily: null, weekly: null, monthly: null, yearly: null };
  }

  const latestDate = new Date(`${latest.date}T00:00:00.000Z`);
  const referenceFor = (days: number) =>
    rateChange(
      latest,
      findOnOrBefore(points, toIsoDate(addDays(latestDate, -days))),
    );

  return {
    daily: referenceFor(CHANGE_OFFSETS.daily),
    weekly: referenceFor(CHANGE_OFFSETS.weekly),
    monthly: referenceFor(CHANGE_OFFSETS.monthly),
    yearly: referenceFor(CHANGE_OFFSETS.yearly),
  };
}

/** Slice the history to the latest N calendar days (inclusive). */
export function sliceSeries(
  points: ExchangeRatePoint[],
  range: EconomyRange,
): ExchangeRatePoint[] {
  const latest = points.at(-1);
  if (!latest) return [];
  const latestDate = new Date(`${latest.date}T00:00:00.000Z`);
  const fromIso = toIsoDate(addDays(latestDate, -(range - 1)));
  return points.filter((point) => point.date >= fromIso);
}

export function buildRangeStats(series: ExchangeRatePoint[]): EconomyRangeStats {
  if (series.length === 0) return { ...EMPTY_RANGE_STATS };

  const rates = series.map((point) => point.rate);
  const first = series[0];
  const last = series[series.length - 1];
  const changeAbsolute = last.rate - first.rate;

  return {
    low: Math.min(...rates),
    high: Math.max(...rates),
    average: rates.reduce((total, rate) => total + rate, 0) / rates.length,
    changeAbsolute,
    changePercent: first.rate > 0 ? (changeAbsolute / first.rate) * 100 : null,
    pointCount: series.length,
  };
}

function providerHomepage(provider: string, fallback: string | null): string | null {
  switch (provider) {
    case "Frankfurter":
      return "https://www.frankfurter.dev/";
    case "open.er-api.com":
      return "https://www.exchangerate-api.com/";
    default:
      return fallback;
  }
}

function collectSources(
  points: ExchangeRatePoint[],
  indicators: IndicatorSnapshot[],
): EconomySource[] {
  const byName = new Map<string, EconomySource>();

  for (const point of points) {
    if (!byName.has(point.provider)) {
      byName.set(point.provider, {
        name: point.provider,
        url: providerHomepage(point.provider, point.sourceUrl),
      });
    }
  }

  for (const indicator of indicators) {
    const name = indicator.sourceName;
    if (!byName.has(name)) {
      byName.set(name, { name, url: indicator.sourceUrl });
    }
  }

  return [...byName.values()];
}

function latestIndicators(rows: IndicatorRow[]): IndicatorSnapshot[] {
  const latestByKey = new Map<string, IndicatorRow>();
  for (const row of rows) {
    if (!latestByKey.has(row.key)) latestByKey.set(row.key, row);
  }

  const order = new Map<string, number>(
    INDICATOR_ORDER.map((key, index) => [key, index]),
  );

  return [...latestByKey.values()]
    .sort((a, b) => {
      const orderA = order.get(a.key) ?? Number.MAX_SAFE_INTEGER;
      const orderB = order.get(b.key) ?? Number.MAX_SAFE_INTEGER;
      return orderA === orderB ? a.key.localeCompare(b.key) : orderA - orderB;
    })
    .map(toIndicator);
}

type LoadedEconomy = {
  points: ExchangeRatePoint[];
  latest: ExchangeRatePoint | null;
  indicators: IndicatorSnapshot[];
  sources: EconomySource[];
  updatedAt: string | null;
};

async function loadEconomy(): Promise<LoadedEconomy> {
  const [latestRow, indicatorRows] = await Promise.all([
    prisma.exchangeRate.findFirst({
      where: { base: BASE_CURRENCY, quote: QUOTE_CURRENCY, rateType: MARKET_RATE_TYPE },
      orderBy: { date: "desc" },
      select: {
        date: true,
        rate: true,
        rateType: true,
        provider: true,
        sourceUrl: true,
      },
    }),
    prisma.economicIndicator.findMany({
      orderBy: [{ key: "asc" }, { asOf: "desc" }],
    }),
  ]);

  const indicators = latestIndicators(indicatorRows);

  if (!latestRow) {
    const updatedAt = indicators[0]?.asOf ?? null;
    return { points: [], latest: null, indicators, sources: collectSources([], indicators), updatedAt };
  }

  const historyStart = addDays(utcDay(latestRow.date), -HISTORY_DAYS);
  const rows = await prisma.exchangeRate.findMany({
    where: {
      base: BASE_CURRENCY,
      quote: QUOTE_CURRENCY,
      rateType: MARKET_RATE_TYPE,
      date: { gte: historyStart },
    },
    orderBy: { date: "asc" },
    select: {
      date: true,
      rate: true,
      rateType: true,
      provider: true,
      sourceUrl: true,
    },
  });

  const points = rows.map(toPoint);
  const latest = points.at(-1) ?? null;
  const latestIndicatorDate = indicators.reduce<string | null>(
    (max, indicator) => (max === null || indicator.asOf > max ? indicator.asOf : max),
    null,
  );
  const updatedAt =
    latest && (latestIndicatorDate === null || latest.date > latestIndicatorDate)
      ? latest.date
      : latestIndicatorDate;

  return {
    points,
    latest,
    indicators,
    sources: collectSources(points, indicators),
    updatedAt,
  };
}

export async function getEconomyData(range: EconomyRange): Promise<EconomyData> {
  const { points, latest, indicators, sources, updatedAt } = await loadEconomy();
  const series = sliceSeries(points, range);

  return {
    base: BASE_CURRENCY,
    quote: QUOTE_CURRENCY,
    range,
    latest,
    changes: buildChanges(points),
    series,
    stats: buildRangeStats(series),
    indicators,
    sources,
    updatedAt,
  };
}

export async function getEconomyDashboardData(): Promise<EconomyDashboardData> {
  const { points, latest, indicators, sources, updatedAt } = await loadEconomy();
  const seriesByRange = {} as Record<EconomyRange, ExchangeRatePoint[]>;
  const statsByRange = {} as Record<EconomyRange, EconomyRangeStats>;

  for (const range of ECONOMY_RANGES) {
    const series = sliceSeries(points, range);
    seriesByRange[range] = series;
    statsByRange[range] = buildRangeStats(series);
  }

  return {
    base: BASE_CURRENCY,
    quote: QUOTE_CURRENCY,
    latest,
    changes: buildChanges(points),
    seriesByRange,
    statsByRange,
    indicators,
    sources,
    updatedAt,
  };
}
