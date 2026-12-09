import type { Prisma, PrismaClient } from "../../generated/prisma/client";
import { NEWS_SOURCES } from "./sources";
import { fetchFeed, fetchOgImage } from "./rss";
import { classifyCategory } from "./classify";
import {
  canonicalizeUrl,
  clusterNewsItems,
  fingerprintTitle,
  normalizeTitle,
  titleTokens,
} from "./dedupe";
import { computeScores, fetchTrendsSnapshot } from "./score";
import { NEWS_CATEGORY_SLUGS } from "./types";
import type {
  FeedFetchResult,
  IngestOptions,
  IngestReport,
  NewsCluster,
  NewsSourceConfig,
  NewsStoryCluster,
  NormalizedNewsItem,
  RawFeedItem,
  TrendsSnapshot,
} from "./types";

const HOUR_MS = 60 * 60 * 1000;
const DEFAULT_TARGET = 900;
const DEFAULT_MAX_WINDOW_HOURS = 168;
const DEFAULT_CONCURRENCY = 8;
const DEFAULT_OG_FETCHES = 60;

interface FetchedFeed {
  source: NewsSourceConfig;
  items: RawFeedItem[];
}

interface NormalizeOutcome {
  items: NormalizedNewsItem[];
  discarded: number;
  outsideWindow: number;
  invalid: number;
  duplicateUrls: number;
}

type CategoryCounts = Record<NewsStoryCluster["categorySlug"], number>;

function emptyCategoryCounts(): CategoryCounts {
  return Object.fromEntries(NEWS_CATEGORY_SLUGS.map((slug) => [slug, 0])) as CategoryCounts;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function runPool<T>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<void>,
): Promise<void> {
  const size = Math.max(1, Math.min(concurrency, items.length));
  let nextIndex = 0;
  const runners = Array.from({ length: size }, async () => {
    while (true) {
      const index = nextIndex;
      nextIndex += 1;
      if (index >= items.length) return;
      await worker(items[index], index);
    }
  });
  await Promise.all(runners);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function hoursSince(date: Date, now: Date): number {
  return Math.max(0, (now.getTime() - date.getTime()) / HOUR_MS);
}

function isFreshEnough(publishedAt: Date, now: Date, maxWindowHours: number): boolean {
  const ageHours = (now.getTime() - publishedAt.getTime()) / HOUR_MS;
  // Accept a small future skew (feeds occasionally publish with a +1h zone bug)
  // but discard anything beyond the freshness window.
  return ageHours <= maxWindowHours && ageHours >= -2;
}

function normalizeFeedItems(
  feeds: readonly FetchedFeed[],
  now: Date,
  maxWindowHours: number,
): NormalizeOutcome {
  const byUrl = new Map<string, NormalizedNewsItem>();
  let discarded = 0;
  let outsideWindow = 0;
  let invalid = 0;
  let duplicateUrls = 0;

  for (const feed of feeds) {
    for (const raw of feed.items) {
      const title = raw.title.trim();
      if (!title || title.length < 8 || !raw.publishedAt) {
        discarded += 1;
        invalid += 1;
        continue;
      }
      if (!isFreshEnough(raw.publishedAt, now, maxWindowHours)) {
        discarded += 1;
        outsideWindow += 1;
        continue;
      }

      const canonicalUrl = canonicalizeUrl(raw.link);
      if (!canonicalUrl) {
        discarded += 1;
        invalid += 1;
        continue;
      }

      const normalizedTitle = normalizeTitle(title);
      const tokens = titleTokens(normalizedTitle);
      if (!normalizedTitle || tokens.length < 2) {
        discarded += 1;
        invalid += 1;
        continue;
      }

      const outletName = feed.source.outletName ?? feed.source.name;
      const summary = raw.summary.trim() || stripTitleFallback(title);
      const classification = classifyCategory(title, summary, feed.source);

      const item: NormalizedNewsItem = {
        source: feed.source,
        outletName,
        title,
        url: canonicalUrl,
        canonicalUrl,
        publishedAt: raw.publishedAt,
        summary: summary.slice(0, 600),
        imageUrl: raw.imageUrl,
        categorySlug: classification.categorySlug,
        normalizedTitle,
        fingerprint: fingerprintTitle(normalizedTitle),
        tokens,
      };

      const existing = byUrl.get(canonicalUrl);
      if (!existing) {
        byUrl.set(canonicalUrl, item);
        continue;
      }

      duplicateUrls += 1;
      discarded += 1;
      if (item.source.credibility > existing.source.credibility) {
        byUrl.set(canonicalUrl, item);
      } else if (!existing.imageUrl && item.imageUrl) {
        existing.imageUrl = item.imageUrl;
      }
    }
  }

  return {
    items: [...byUrl.values()],
    discarded,
    outsideWindow,
    invalid,
    duplicateUrls,
  };
}

function stripTitleFallback(title: string): string {
  return title.trim();
}

function clusterScores(
  clusters: NewsStoryCluster[],
  trends: TrendsSnapshot,
  now: Date,
): NewsCluster[] {
  return clusters.map((cluster) => ({
    ...cluster,
    scores: computeScores(cluster, trends, now),
  }));
}

function selectCandidates(
  clusters: readonly NewsCluster[],
  perCategory: number,
  windowOption: IngestOptions["windowHours"],
  maxWindowHours: number,
  now: Date,
): {
  selected: NewsCluster[];
  perCategory: CategoryCounts;
  windowByCategory: Partial<Record<NewsStoryCluster["categorySlug"], number>>;
} {
  const selected: NewsCluster[] = [];
  const counts = emptyCategoryCounts();
  const windowByCategory: Partial<Record<NewsStoryCluster["categorySlug"], number>> = {};

  const fixedWindow = typeof windowOption === "number" ? windowOption : null;
  const candidateWindows =
    fixedWindow !== null
      ? [fixedWindow]
      : [...new Set([24, 72, maxWindowHours])].filter(
          (hours) => hours > 0 && hours <= maxWindowHours,
        );

  for (const category of NEWS_CATEGORY_SLUGS) {
    const inCategory = clusters.filter((cluster) => cluster.categorySlug === category);
    let chosen: NewsCluster[] = [];
    let windowUsed = maxWindowHours;

    for (const window of candidateWindows) {
      const eligible = inCategory.filter(
        (cluster) => hoursSince(cluster.latestPublishedAt, now) <= window,
      );
      chosen = eligible;
      windowUsed = window;

      if (fixedWindow !== null) break;
      if (eligible.length >= perCategory) break;
    }

    chosen = [...chosen]
      .sort((a, b) => {
        if (b.scores.trending !== a.scores.trending) {
          return b.scores.trending - a.scores.trending;
        }
        return b.latestPublishedAt.getTime() - a.latestPublishedAt.getTime();
      })
      .slice(0, perCategory);

    counts[category] = chosen.length;
    windowByCategory[category] = windowUsed;
    selected.push(...chosen);
  }

  return { selected, perCategory: counts, windowByCategory };
}

function attachBestImages(clusters: readonly NewsCluster[]): void {
  for (const cluster of clusters) {
    if (!cluster.primary.imageUrl) {
      const withImage = cluster.items.find((item) => item.imageUrl);
      if (withImage?.imageUrl) cluster.primary.imageUrl = withImage.imageUrl;
    }
  }
}

async function enrichOgImages(
  clusters: readonly NewsCluster[],
  maxFetches: number,
  concurrency: number,
  onProgress: (message: string) => void,
): Promise<number> {
  if (maxFetches <= 0) return 0;

  const missing = clusters
    .filter((cluster) => !cluster.items.some((item) => item.imageUrl))
    .slice(0, maxFetches);
  if (missing.length === 0) return 0;

  let fetched = 0;
  await runPool(missing, Math.min(concurrency, 6), async (cluster) => {
    const image = await fetchOgImage(cluster.primary.url);
    if (image) {
      cluster.primary.imageUrl = image;
      fetched += 1;
    }
  });

  if (fetched > 0) onProgress(`og:image ditemukan untuk ${fetched}/${missing.length} kandidat`);
  return fetched;
}

async function upsertSources(
  prisma: PrismaClient,
  concurrency: number,
): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  await runPool(NEWS_SOURCES, concurrency, async (source) => {
    const row = await prisma.newsSource.upsert({
      where: { rssUrl: source.rssUrl },
      create: {
        name: source.name,
        slug: source.slug,
        homepageUrl: source.homepageUrl,
        rssUrl: source.rssUrl,
        defaultCategorySlug: source.defaultCategorySlug,
        language: source.language,
        country: source.country,
        credibility: source.credibility,
        isActive: true,
      },
      update: {
        name: source.name,
        homepageUrl: source.homepageUrl,
        defaultCategorySlug: source.defaultCategorySlug,
        language: source.language,
        country: source.country,
        credibility: source.credibility,
        isActive: true,
      },
      select: { id: true },
    });
    ids.set(source.slug, row.id);
  });
  return ids;
}

type CandidateSharedData = Omit<Prisma.NewsCandidateUncheckedCreateInput, "url">;

function candidateData(cluster: NewsCluster): CandidateSharedData {
  return {
    originalTitle: cluster.primary.title,
    editorialTitle: null,
    canonicalUrl: cluster.primary.canonicalUrl,
    outletName: cluster.primary.outletName,
    publishedAt: cluster.primary.publishedAt,
    eventAt: cluster.earliestPublishedAt,
    categorySlug: cluster.categorySlug,
    summary: cluster.primary.summary,
    topics: [],
    imageUrl: cluster.primary.imageUrl,
    fingerprint: cluster.primary.fingerprint,
    clusterKey: cluster.clusterKey,
    relevanceScore: cluster.scores.relevance,
    popularityScore: cluster.scores.popularity,
    coverageScore: cluster.scores.coverage,
    recencyScore: cluster.scores.recency,
    developmentScore: cluster.scores.development,
    trendingScore: cluster.scores.trending,
    scoreNotes: cluster.scores.notes,
  };
}

interface PersistCounters {
  candidatesUpserted: number;
  candidateSourcesUpserted: number;
  staleClustersMerged: number;
}

async function persistCluster(
  prisma: PrismaClient,
  cluster: NewsCluster,
  sourceIds: ReadonlyMap<string, string>,
  counters: PersistCounters,
): Promise<void> {
  const urls = cluster.items.map((item) => item.url);
  const matches = await prisma.newsCandidate.findMany({
    where: {
      OR: [{ url: { in: urls } }, { clusterKey: cluster.clusterKey }],
    },
    select: { id: true, url: true, clusterKey: true },
  });

  const target =
    matches.find((row) => row.url === cluster.primary.url) ??
    matches.find((row) => row.clusterKey === cluster.clusterKey) ??
    matches[0] ??
    null;

  const staleIds = matches.filter((row) => row.id !== target?.id).map((row) => row.id);
  if (staleIds.length > 0) {
    await prisma.newsCandidate.deleteMany({ where: { id: { in: staleIds } } });
    counters.staleClustersMerged += staleIds.length;
  }

  const shared = candidateData(cluster);
  let candidateId: string;

  if (target) {
    await prisma.newsCandidate.update({
      where: { id: target.id },
      data: shared,
    });
    candidateId = target.id;
  } else {
    const created = await prisma.newsCandidate.create({
      data: { ...shared, url: cluster.primary.url },
      select: { id: true },
    });
    candidateId = created.id;
  }
  counters.candidatesUpserted += 1;

  // Refresh provenance rows for this cluster. Keeping CandidateSource fresh is
  // more important than preserving row ids: the cluster key is the stable id.
  await prisma.candidateSource.deleteMany({ where: { candidateId } });

  const rows: Prisma.CandidateSourceCreateManyInput[] = cluster.items.map((item) => ({
    candidateId,
    sourceId: sourceIds.get(item.source.slug) ?? null,
    outletName: item.outletName,
    title: item.title,
    url: item.url,
    publishedAt: item.publishedAt,
    excerpt: item.summary.slice(0, 500) || null,
    isPrimary: item.url === cluster.primary.url,
  }));

  if (rows.length > 0) {
    await prisma.candidateSource.createMany({ data: rows });
    counters.candidateSourcesUpserted += rows.length;
  }
}

async function readDatabaseCounts(
  prisma: PrismaClient,
): Promise<{ total: number; perCategory: CategoryCounts }> {
  const rows = await prisma.newsCandidate.findMany({ select: { categorySlug: true } });
  const perCategory = emptyCategoryCounts();
  for (const row of rows) {
    const slug = row.categorySlug as NewsStoryCluster["categorySlug"];
    if (slug in perCategory) perCategory[slug] += 1;
  }
  return { total: rows.length, perCategory };
}

function sourceNotes(feedResults: readonly FeedFetchResult[]): string[] {
  const notes: string[] = [];
  const failed = feedResults.filter((result) => !result.ok);
  if (failed.length > 0) {
    const examples = failed
      .slice(0, 6)
      .map((result) => `${result.source.slug}: ${result.error ?? "tanpa item"}`)
      .join("; ");
    notes.push(`${failed.length} feed gagal — ${examples}${failed.length > 6 ? "; …" : ""}`);
  }
  const fallback = NEWS_SOURCES.filter((source) => source.notes);
  if (fallback.length > 0) {
    notes.push(`${fallback.length} sumber memakai Google News fallback (RSS resmi tidak tersedia/blokir).`);
  }
  return notes;
}

export async function runIngest(
  prisma: PrismaClient,
  options: IngestOptions = {},
): Promise<IngestReport> {
  const startedAt = new Date();
  const onProgress = options.onProgress ?? (() => undefined);
  const target = Math.max(0, options.target ?? DEFAULT_TARGET);
  const perCategory = Math.max(1, options.perCategory ?? Math.ceil(target / NEWS_CATEGORY_SLUGS.length));
  const concurrency = clamp(options.concurrency ?? DEFAULT_CONCURRENCY, 1, 24);
  const maxWindowHours = clamp(options.maxWindowHours ?? DEFAULT_MAX_WINDOW_HOURS, 1, 24 * 14);
  const trendsPromise = fetchTrendsSnapshot();

  onProgress(`Mengambil ${NEWS_SOURCES.length} feed (concurrency ${concurrency})…`);
  const fetched: FetchedFeed[] = [];
  const feedResults: FeedFetchResult[] = [];

  await runPool(NEWS_SOURCES, concurrency, async (source) => {
    const outcome = await fetchFeed(source);
    const ok = !outcome.error && outcome.items.length > 0;
    if (ok) fetched.push({ source, items: outcome.items });
    feedResults.push({
      source,
      ok,
      itemCount: outcome.items.length,
      durationMs: outcome.durationMs,
      error: outcome.error,
    });
  });

  feedResults.sort((a, b) => a.source.slug.localeCompare(b.source.slug));

  // Google News rate-limits bursts of site queries. Retry the failed ones
  // sequentially; the rest of the pipeline never depends on any single feed.
  const googleFailures = feedResults.filter(
    (result) => !result.ok && result.source.rssUrl.includes("news.google.com"),
  );
  for (const result of googleFailures) {
    await sleep(1_500);
    const retry = await fetchFeed(result.source);
    result.durationMs += retry.durationMs;
    if (!retry.error && retry.items.length > 0) {
      fetched.push({ source: result.source, items: retry.items });
      result.ok = true;
      result.itemCount = retry.items.length;
      result.error = undefined;
      onProgress(`Retry ${result.source.slug}: ${retry.items.length} item`);
    } else {
      result.error = retry.error ?? "tidak ada item";
    }
  }

  const feedsSucceeded = feedResults.filter((result) => result.ok).length;
  const feedsFailed = feedResults.length - feedsSucceeded;
  const rawItems = fetched.reduce((sum, feed) => sum + feed.items.length, 0);

  onProgress(
    `Feed selesai: ${feedsSucceeded} sukses, ${feedsFailed} gagal, ${rawItems} item mentah.`,
  );

  const now = new Date();
  const normalized = normalizeFeedItems(fetched, now, maxWindowHours);
  onProgress(
    `Normalisasi: ${normalized.items.length} item valid, ${normalized.discarded} dibuang ` +
      `(${normalized.outsideWindow} di luar jendela, ${normalized.invalid} tidak valid, ` +
      `${normalized.duplicateUrls} URL duplikat).`,
  );

  const trends = await trendsPromise;
  onProgress(`Google Trends: ${trends.note}`);

  const { clusters, mergedItems } = clusterNewsItems(normalized.items);
  onProgress(
    `Klaster: ${clusters.length} cerita unik, ${mergedItems} item digabung ke cerita lain.`,
  );

  const scored = clusterScores(clusters, trends, now);
  const { selected, perCategory: selectedPerCategory, windowByCategory } = selectCandidates(
    scored,
    perCategory,
    options.windowHours ?? "auto",
    maxWindowHours,
    now,
  );
  onProgress(
    `Seleksi: ${selected.length} kandidat (target ${perCategory}/kategori, maks ${maxWindowHours} jam).`,
  );

  attachBestImages(selected);

  let ogImagesFetched = 0;
  if (!options.dryRun) {
    ogImagesFetched = await enrichOgImages(
      selected,
      options.maxOgImageFetches ?? DEFAULT_OG_FETCHES,
      4,
      onProgress,
    );
  }

  const counters: PersistCounters = {
    candidatesUpserted: 0,
    candidateSourcesUpserted: 0,
    staleClustersMerged: 0,
  };
  let sourcesUpserted = 0;
  let dbCounts: { total: number; perCategory: CategoryCounts } = {
    total: 0,
    perCategory: emptyCategoryCounts(),
  };
  const notes = sourceNotes(feedResults);

  if (!options.dryRun) {
    onProgress("Menulis NewsSource…");
    const sourceIds = await upsertSources(prisma, concurrency);
    sourcesUpserted = sourceIds.size;

    onProgress(`Menulis ${selected.length} kandidat…`);
    await runPool(selected, 6, async (cluster) => {
      try {
        await persistCluster(prisma, cluster, sourceIds, counters);
      } catch (error) {
        notes.push(`Gagal menulis ${cluster.primary.url}: ${errorMessage(error)}`);
      }
    });

    dbCounts = await readDatabaseCounts(prisma);
    onProgress(
      `Database: ${dbCounts.total} kandidat total; ${counters.candidatesUpserted} di-upsert pada run ini.`,
    );
  } else {
    notes.push("Dry run: tidak ada penulisan database.");
  }

  const finishedAt = new Date();
  const report: IngestReport = {
    startedAt,
    finishedAt,
    durationMs: finishedAt.getTime() - startedAt.getTime(),
    sourcesConfigured: NEWS_SOURCES.length,
    feedsSucceeded,
    feedsFailed,
    feedResults,
    rawItems,
    validItems: normalized.items.length,
    discardedItems: normalized.discarded,
    clusters: clusters.length,
    mergedItems,
    selectedCandidates: selected.length,
    perCategory: selectedPerCategory,
    windowHoursByCategory: windowByCategory,
    trends,
    ogImagesFetched,
    database: {
      sourcesUpserted,
      candidatesUpserted: counters.candidatesUpserted,
      candidateSourcesUpserted: counters.candidateSourcesUpserted,
      staleClustersMerged: counters.staleClustersMerged,
      totalCandidates: dbCounts.total,
      perCategory: dbCounts.perCategory,
    },
    notes,
  };

  return report;
}
