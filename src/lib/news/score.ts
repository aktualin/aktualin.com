import { XMLParser } from "fast-xml-parser";
import { normalizeTitle, titleTokens } from "./dedupe";
import type {
  NewsScoreBreakdown,
  NewsStoryCluster,
  TrendsSnapshot,
} from "./types";

const HOUR_MS = 60 * 60 * 1000;
const TRENDS_URL = "https://trends.google.com/trending/rss?geo=ID";
const USER_AGENT =
  "Mozilla/5.0 (compatible; AktualinBot/1.0; +https://aktualin.com/bot) AppleWebKit/537.36";

const INDONESIA_KEYWORDS = [
  "indonesia",
  "indonesian",
  "jakarta",
  "jawa",
  "sumatera",
  "sumatra",
  "kalimantan",
  "sulawesi",
  "papua",
  "bali",
  "nusa tenggara",
  "maluku",
  "aceh",
  "medan",
  "surabaya",
  "bandung",
  "semarang",
  "makassar",
  "denpasar",
  "yogyakarta",
  "palembang",
  "balikpapan",
  "manado",
  "padang",
  "pekanbaru",
  "batam",
  "rupiah",
  "presiden",
  "menteri",
  "prabowo",
  "jokowi",
  "dpr",
  "kpk",
  "polri",
  "tni",
  "bank indonesia",
  "rupiah",
  "bumn",
  "umkm",
  "pemilu",
  "pilkada",
  "nasional",
] as const;

const CATEGORY_RELEVANCE: Record<string, number> = {
  nasional: 4,
  ekonomi: 4,
  bisnis: 3,
  viral: 3,
  olahraga: 3,
  "gaya-hidup": 3,
  teknologi: 2,
  hiburan: 2,
  internasional: 2,
};

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function hoursBetween(from: Date, to: Date): number {
  return Math.max(0, (to.getTime() - from.getTime()) / HOUR_MS);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Exponential recency curve: 25 at publication, ~15.8 after 24h, ~6.2 after 72h. */
export function recencyScore(publishedAt: Date, now: Date): number {
  return round2(25 * Math.exp(-hoursBetween(publishedAt, now) / 36));
}

function coverageFactor(outlets: number): number {
  return clamp(outlets / 5, 0, 1);
}

function trendOverlapScore(cluster: NewsStoryCluster, trends: TrendsSnapshot): number {
  if (!trends.available || trends.entries.length === 0) return 0;
  const storyTokens = new Set(cluster.primary.tokens);
  if (storyTokens.size === 0) return 0;

  let best = 0;
  for (const entry of trends.entries) {
    if (entry.length === 0) continue;
    const matched = entry.filter((token) => storyTokens.has(token)).length;
    if (matched === 0) continue;
    const coverage = matched / Math.min(entry.length, storyTokens.size);
    if (coverage >= 0.5) best = Math.max(best, 1);
    else if (coverage >= 0.3) best = Math.max(best, 0.6);
    else if (coverage >= 0.15) best = Math.max(best, 0.3);
    else best = Math.max(best, 0.1);
  }
  return best;
}

function relevanceScore(cluster: NewsStoryCluster): { score: number; indonesiaHits: number } {
  const haystack = `${cluster.primary.title} ${cluster.primary.summary}`.toLowerCase();
  const hits = new Set<string>();
  for (const keyword of INDONESIA_KEYWORDS) {
    if (haystack.includes(keyword)) hits.add(keyword);
  }

  const isIndonesianSource =
    cluster.primary.source.country === "ID" || cluster.primary.source.language === "id";
  const sourceBase = isIndonesianSource ? 6 : 2;
  const keywordPoints = Math.min(8, hits.size * 2);
  const categoryPoints = CATEGORY_RELEVANCE[cluster.categorySlug] ?? 2;
  return {
    score: round2(clamp(sourceBase + keywordPoints + categoryPoints, 0, 20)),
    indonesiaHits: hits.size,
  };
}

function developmentScore(cluster: NewsStoryCluster, now: Date): number {
  if (cluster.items.length <= 1) return 0;
  const latestRecency = 6 * Math.exp(-hoursBetween(cluster.latestPublishedAt, now) / 24);
  const spanHours =
    (cluster.latestPublishedAt.getTime() - cluster.earliestPublishedAt.getTime()) / HOUR_MS;
  const spanPoints = spanHours >= 6 ? 4 : spanHours >= 2 ? 2.5 : 0.5;
  return round2(clamp(latestRecency + spanPoints, 0, 10));
}

export function computeScores(
  cluster: NewsStoryCluster,
  trends: TrendsSnapshot,
  now: Date = new Date(),
): NewsScoreBreakdown {
  const outletCount = cluster.outlets.length;
  const recency = recencyScore(cluster.latestPublishedAt, now);
  const coverage = round2(20 * coverageFactor(outletCount));
  const relevance = relevanceScore(cluster);
  const development = developmentScore(cluster, now);

  const trendMatch = trendOverlapScore(cluster, trends);
  const sourcePopularity = 15 * coverageFactor(outletCount);
  const popularity = trends.available
    ? round2(sourcePopularity + 10 * trendMatch)
    : round2(25 * coverageFactor(outletCount));

  const score = round2(recency + popularity + coverage + relevance.score + development);
  const trendNote = trends.available
    ? trendMatch > 0
      ? `Google Trends ID cocok (${Math.round(trendMatch * 100)}%)`
      : "Google Trends ID tersedia, tidak ada kecocokan"
    : "data tren terbatas: Google Trends ID tidak tersedia";

  const notes = [
    `${outletCount} media (${cluster.outlets.slice(0, 4).join(", ")}${
      outletCount > 4 ? ", …" : ""
    })`,
    trendNote,
    `sumber ${cluster.primary.source.language.toUpperCase()}/${cluster.primary.source.country}`,
    `sebaran ${Math.round(
      (cluster.latestPublishedAt.getTime() - cluster.earliestPublishedAt.getTime()) / HOUR_MS,
    )} jam`,
    `${relevance.indonesiaHits} kata kunci Indonesia`,
  ].join("; ");

  return {
    recency,
    popularity,
    coverage,
    relevance: relevance.score,
    development,
    trending: score,
    notes,
  };
}

function asArray(value: unknown): unknown[] {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

function textOf(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  if (Array.isArray(value)) return value.map(textOf).join(" ");
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    for (const key of ["#text", "#cdata"]) {
      const text = record[key];
      if (typeof text === "string") return text;
    }
  }
  return "";
}

export async function fetchTrendsSnapshot(timeoutMs = 12_000): Promise<TrendsSnapshot> {
  try {
    const response = await fetch(TRENDS_URL, {
      headers: {
        "user-agent": USER_AGENT,
        accept: "application/rss+xml, application/xml, text/xml",
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const xml = await response.text();
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: "@_",
      trimValues: true,
      parseTagValue: false,
      parseAttributeValue: false,
    });
    const document = parser.parse(xml) as unknown;
    const rss =
      document && typeof document === "object"
        ? (document as Record<string, unknown>).rss
        : undefined;
    const channel =
      rss && typeof rss === "object" ? (rss as Record<string, unknown>).channel : undefined;
    const items =
      channel && typeof channel === "object"
        ? asArray((channel as Record<string, unknown>).item)
        : [];

    const entries: string[][] = [];
    for (const item of items) {
      if (!item || typeof item !== "object") continue;
      const record = item as Record<string, unknown>;
      const headline = normalizeTitle(textOf(record.title));
      if (headline) entries.push(titleTokens(headline));

      for (const newsItem of asArray(record["ht:news_item"])) {
        if (!newsItem || typeof newsItem !== "object") continue;
        const newsRecord = newsItem as Record<string, unknown>;
        const newsTitle = normalizeTitle(textOf(newsRecord["ht:news_item_title"]));
        if (newsTitle) entries.push(titleTokens(newsTitle));
      }
    }

    if (entries.length === 0) {
      return {
        available: false,
        fetchedAt: new Date(),
        entries: [],
        itemCount: 0,
        note: "Google Trends ID tidak mengembalikan item",
      };
    }

    return {
      available: true,
      fetchedAt: new Date(),
      entries,
      itemCount: items.length,
      note: `${items.length} tren harian ID, ${entries.length} headline referensi`,
    };
  } catch (error) {
    return {
      available: false,
      fetchedAt: new Date(),
      entries: [],
      itemCount: 0,
      note: `Google Trends ID gagal: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}
