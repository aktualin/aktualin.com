// Shared types for the Phase 4 ingestion pipeline.
//
// The pipeline is deliberately plain TypeScript: feed parsing, normalisation,
// classification, clustering, and scoring are all pure functions so they can be
// exercised without a database. `ingest.ts` is the only DB-aware module.

export const NEWS_CATEGORY_SLUGS = [
  "nasional",
  "ekonomi",
  "internasional",
  "teknologi",
  "bisnis",
  "olahraga",
  "hiburan",
  "gaya-hidup",
  "viral",
] as const;

export type NewsCategorySlug = (typeof NEWS_CATEGORY_SLUGS)[number];

export interface NewsSourceConfig {
  name: string;
  slug: string;
  homepageUrl: string;
  rssUrl: string;
  defaultCategorySlug: NewsCategorySlug;
  language: string;
  country: string;
  /** 0–100 trust weight. Kept in the 50–90 range for newsroom sources. */
  credibility: number;
  /**
   * Human-readable outlet name used in CandidateSource/NewsCandidate. For
   * Google News fallbacks this is the publisher, not the aggregator.
   */
  outletName?: string;
  /** Free-form note shown in reports (e.g. "official RSS unavailable"). */
  notes?: string;
}

export interface RawFeedItem {
  title: string;
  link: string;
  publishedAt: Date | null;
  summary: string;
  imageUrl: string | null;
  sourceName: string | null;
}

export interface FeedFetchResult {
  source: NewsSourceConfig;
  ok: boolean;
  itemCount: number;
  durationMs: number;
  error?: string;
}

export interface NormalizedNewsItem {
  source: NewsSourceConfig;
  outletName: string;
  title: string;
  url: string;
  canonicalUrl: string;
  publishedAt: Date;
  summary: string;
  imageUrl: string | null;
  categorySlug: NewsCategorySlug;
  normalizedTitle: string;
  fingerprint: string;
  tokens: string[];
}

export interface NewsScoreBreakdown {
  recency: number;
  popularity: number;
  coverage: number;
  relevance: number;
  development: number;
  /** Sum of the five components above, 0–100. */
  trending: number;
  notes: string;
}

export interface NewsStoryCluster {
  /** Stable hash of every member fingerprint, so it survives a primary change. */
  clusterKey: string;
  items: NormalizedNewsItem[];
  primary: NormalizedNewsItem;
  categorySlug: NewsCategorySlug;
  earliestPublishedAt: Date;
  latestPublishedAt: Date;
  /** Distinct outlet names backing this cluster. */
  outlets: string[];
}

export interface NewsCluster extends NewsStoryCluster {
  scores: NewsScoreBreakdown;
}

export interface TrendsSnapshot {
  available: boolean;
  fetchedAt: Date;
  /** Normalised trend headline token sets, used for popularity matching. */
  entries: string[][];
  itemCount: number;
  note: string;
}

export interface IngestOptions {
  /** Total candidate target across all categories. Default 900. */
  target?: number;
  /** Per-category target. Derived from target when omitted. */
  perCategory?: number;
  /** Feed fetch concurrency. Default 8. */
  concurrency?: number;
  /** Hard upper bound of the freshness window. Default 168 (7 days). */
  maxWindowHours?: number;
  /** "auto" walks 24h → 72h → 7d, or pin a single window. */
  windowHours?: "auto" | 24 | 72 | 168;
  /** Best-effort og:image lookups for items that have no feed image. */
  maxOgImageFetches?: number;
  /** When true, do all work but skip database writes. */
  dryRun?: boolean;
  /** Called for progress lines while a long ingest runs. */
  onProgress?: (message: string) => void;
}

export interface IngestReport {
  startedAt: Date;
  finishedAt: Date;
  durationMs: number;
  sourcesConfigured: number;
  feedsSucceeded: number;
  feedsFailed: number;
  feedResults: FeedFetchResult[];
  rawItems: number;
  validItems: number;
  discardedItems: number;
  clusters: number;
  mergedItems: number;
  selectedCandidates: number;
  perCategory: Record<NewsCategorySlug, number>;
  windowHoursByCategory: Partial<Record<NewsCategorySlug, number>>;
  trends: TrendsSnapshot;
  ogImagesFetched: number;
  database: {
    sourcesUpserted: number;
    candidatesUpserted: number;
    candidateSourcesUpserted: number;
    staleClustersMerged: number;
    totalCandidates: number;
    perCategory: Record<NewsCategorySlug, number>;
  };
  notes: string[];
}
