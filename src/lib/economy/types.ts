// Shared, serialisable types for the economy dashboard and its public API.
// Everything here is safe to pass from a server component into a client
// component: dates are ISO strings, never Date instances.

/** Windows offered by the dashboard range picker (in calendar days). */
export const ECONOMY_RANGES = [7, 30, 90, 365, 1825] as const;

export type EconomyRange = (typeof ECONOMY_RANGES)[number];

export function isEconomyRange(value: number): value is EconomyRange {
  return (ECONOMY_RANGES as readonly number[]).includes(value);
}

export const ECONOMY_RANGE_LABELS: Record<EconomyRange, string> = {
  7: "7 hari",
  30: "30 hari",
  90: "90 hari",
  365: "1 tahun",
  1825: "5 tahun",
};

/** One observation of the USD/IDR market rate on a given date. */
export interface ExchangeRatePoint {
  /** ISO calendar date, `YYYY-MM-DD` (stored as @db.Date). */
  date: string;
  rate: number;
  provider: string;
  rateType: string;
  sourceUrl: string | null;
}

export interface ExchangeRateChange {
  /** Absolute movement in rupiah per USD (latest − reference). */
  absolute: number;
  /** Movement as a percentage of the reference rate. */
  percent: number;
  fromDate: string;
  fromRate: number;
  toDate: string;
  toRate: number;
}

export interface EconomyChanges {
  daily: ExchangeRateChange | null;
  weekly: ExchangeRateChange | null;
  monthly: ExchangeRateChange | null;
  yearly: ExchangeRateChange | null;
}

export interface EconomyRangeStats {
  /** Lowest and highest rate inside the selected window. */
  low: number | null;
  high: number | null;
  average: number | null;
  /** Movement between the first and last observation in the window. */
  changeAbsolute: number | null;
  changePercent: number | null;
  pointCount: number;
}

/** Latest stored value of one official/economic indicator (never invented). */
export interface IndicatorSnapshot {
  key: string;
  label: string;
  value: number;
  unit: string;
  period: string | null;
  asOf: string;
  sourceName: string;
  sourceUrl: string | null;
  notes: string | null;
}

export interface EconomySource {
  name: string;
  url: string | null;
}

export interface EconomyData {
  base: string;
  quote: string;
  range: EconomyRange;
  latest: ExchangeRatePoint | null;
  changes: EconomyChanges;
  series: ExchangeRatePoint[];
  stats: EconomyRangeStats;
  indicators: IndicatorSnapshot[];
  sources: EconomySource[];
  /** Most recent observation date, or null when the table is empty. */
  updatedAt: string | null;
}

/** Payload consumed by the dashboard page: every range pre-sliced. */
export interface EconomyDashboardData
  extends Omit<EconomyData, "range" | "series" | "stats"> {
  seriesByRange: Record<EconomyRange, ExchangeRatePoint[]>;
  statsByRange: Record<EconomyRange, EconomyRangeStats>;
}

export const EMPTY_RANGE_STATS: EconomyRangeStats = {
  low: null,
  high: null,
  average: null,
  changeAbsolute: null,
  changePercent: null,
  pointCount: 0,
};
