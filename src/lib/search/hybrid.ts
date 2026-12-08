import { prisma } from "@/lib/prisma";
import { generateEmbedding } from "./embeddings";

export interface UnifiedSearchFilters {
  category?: string;
  contentType?: "article" | "research" | "all";
  formats?: Array<"PHOTO" | "VIDEO" | "INFOGRAPHIC" | "COLUMN">;
  dateFrom?: string;
  dateTo?: string;
  dateRange?: "24h" | "7d" | "30d" | "365d";
  author?: string;
  sortBy?: "relevance" | "newest";
  page?: number;
  limit?: number;
  userId?: string | null;
}

export interface UnifiedSearchResult {
  id: string;
  type: "article" | "research";
  title: string;
  summary: string;
  category: string;
  author: string;
  url: string;
  publishedAt: string | null;
  relevanceScore: number;
  accessLevel: "PUBLIC" | "SUBSCRIBER" | "PAID";
  thumbnailUrl: string;
  thumbnailAlt: string;
  format: "STANDARD" | "PHOTO" | "VIDEO" | "INFOGRAPHIC" | "COLUMN";
}

interface RankedChunk {
  documentType: "ARTICLE" | "RESEARCH";
  documentId: string;
  title: string;
  summary: string;
  categoryName: string;
  authorName: string;
  publishedAt: Date | null;
  url: string;
  accessLevel: "PUBLIC" | "SUBSCRIBER" | "PAID";
  articleFormat: "STANDARD" | "PHOTO" | "VIDEO" | "INFOGRAPHIC" | "COLUMN";
  rank?: number;
  similarity?: number;
}

function rrfMerge(keywordRows: RankedChunk[], semanticRows: RankedChunk[]): RankedChunk[] {
  const scores = new Map<string, { row: RankedChunk; score: number }>();

  keywordRows.forEach((row, index) => {
    const key = `${row.documentType}:${row.documentId}`;
    const existing = scores.get(key);
    const score = 1 / (60 + index + 1);
    scores.set(key, {
      row: existing?.row ?? row,
      score: (existing?.score ?? 0) + score,
    });
  });

  semanticRows.forEach((row, index) => {
    const key = `${row.documentType}:${row.documentId}`;
    const existing = scores.get(key);
    const score = 1 / (60 + index + 1);
    scores.set(key, {
      row: existing?.row ?? row,
      score: (existing?.score ?? 0) + score,
    });
  });

  return [...scores.values()]
    .sort((a, b) => b.score - a.score)
    .map(({ row, score }) => ({ ...row, rank: score }));
}

function validDate(value: string | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? null : date;
}

async function getAccessEntitlements(userId: string | null) {
  if (!userId) return { subscriber: false, paidResearchIds: new Set<string>() };

  const [subscription, purchases] = await Promise.all([
    prisma.subscription.findFirst({
      where: {
        userId,
        status: "ACTIVE",
        expiresAt: { gt: new Date() },
      },
      select: { id: true },
    }),
    prisma.researchPurchase.findMany({
      where: {
        userId,
        status: "ACTIVE",
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
      select: { researchId: true },
    }),
  ]);

  return {
    subscriber: Boolean(subscription),
    paidResearchIds: new Set(purchases.map((purchase) => purchase.researchId)),
  };
}

export async function unifiedSearch(
  query: string,
  filters: UnifiedSearchFilters = {},
): Promise<{ items: UnifiedSearchResult[]; total: number }> {
  const term = query.trim();
  if (term.length < 2) return { items: [], total: 0 };

  const requestedPage = Math.trunc(filters.page ?? 1);
  const page = Number.isFinite(requestedPage)
    ? Math.min(1000, Math.max(1, requestedPage))
    : 1;
  const requestedLimit = Math.trunc(filters.limit ?? 20);
  const limit = Number.isFinite(requestedLimit)
    ? Math.min(50, Math.max(1, requestedLimit))
    : 20;
  const candidateLimit = Math.min(500, Math.max(limit * page * 4, 100));
  const formats = (filters.formats ?? []).filter((format) =>
    ["PHOTO", "VIDEO", "INFOGRAPHIC", "COLUMN"].includes(format),
  );
  const category = filters.category ?? null;
  const dateFrom = validDate(filters.dateFrom);
  const dateTo = validDate(filters.dateTo);
  const dateRange = (["24h", "7d", "30d", "365d"] as const).find(
    (range) => range === filters.dateRange,
  ) ?? null;
  const documentType =
    filters.contentType === "article"
      ? "ARTICLE"
      : filters.contentType === "research"
        ? "RESEARCH"
        : null;

  const keywordRows = (await prisma.$queryRawUnsafe(
    `
      WITH ranked_chunks AS (
        SELECT DISTINCT ON ("documentType", "documentId")
          "documentType", "documentId", "title", "summary", "categoryName",
          "authorName", "publishedAt", "url", "accessLevel", "articleFormat",
          ts_rank_cd("searchVector", plainto_tsquery('simple', $1)) AS "rank"
        FROM "SearchChunk"
        WHERE "isPublished" = true
          AND "publishedAt" IS NOT NULL
          AND "publishedAt" <= CURRENT_TIMESTAMP
          AND "searchVector" @@ plainto_tsquery('simple', $1)
          AND (cardinality($3::text[]) = 0 OR (
            "documentType" = 'ARTICLE'
            AND "articleFormat" = ANY($3::"ArticleFormat"[])
          ))
          AND ($4::text IS NULL OR lower("categoryName") = lower($4::text))
          AND ($5::timestamptz IS NULL OR "publishedAt" >= $5::timestamptz)
          AND ($6::timestamptz IS NULL OR "publishedAt" <= $6::timestamptz)
          AND ($7::text IS NULL OR "documentType"::text = $7::text)
          AND ($8::text IS NULL OR "publishedAt" >= CURRENT_TIMESTAMP - CASE $8::text
            WHEN '24h' THEN INTERVAL '24 hours'
            WHEN '7d' THEN INTERVAL '7 days'
            WHEN '30d' THEN INTERVAL '30 days'
            WHEN '365d' THEN INTERVAL '365 days'
          END)
        ORDER BY "documentType", "documentId",
          ts_rank_cd("searchVector", plainto_tsquery('simple', $1)) DESC
      )
      SELECT * FROM ranked_chunks
      ORDER BY "rank" DESC, "publishedAt" DESC
      LIMIT $2
    `,
    term,
    candidateLimit,
    formats,
    category,
    dateFrom,
    dateTo,
    documentType,
    dateRange,
  )) as RankedChunk[];

  const semanticRows: RankedChunk[] = [];
  try {
    const embedding = await generateEmbedding(term);
    const vector = `[${embedding.join(",")}]`;
    const rows = (await prisma.$queryRawUnsafe(
      `
        WITH ranked_chunks AS (
          SELECT DISTINCT ON ("documentType", "documentId")
            "documentType", "documentId", "title", "summary", "categoryName",
            "authorName", "publishedAt", "url", "accessLevel", "articleFormat",
            1 - ("embedding" <=> CAST($1 AS extensions.vector(384))) AS "similarity"
          FROM "SearchChunk"
          WHERE "isPublished" = true
            AND "publishedAt" IS NOT NULL
            AND "publishedAt" <= CURRENT_TIMESTAMP
            AND "embedding" IS NOT NULL
            AND (cardinality($4::text[]) = 0 OR (
              "documentType" = 'ARTICLE'
              AND "articleFormat" = ANY($4::"ArticleFormat"[])
            ))
            AND ($5::text IS NULL OR lower("categoryName") = lower($5::text))
            AND ($6::timestamptz IS NULL OR "publishedAt" >= $6::timestamptz)
            AND ($7::timestamptz IS NULL OR "publishedAt" <= $7::timestamptz)
            AND ($8::text IS NULL OR "documentType"::text = $8::text)
            AND ($9::text IS NULL OR "publishedAt" >= CURRENT_TIMESTAMP - CASE $9::text
              WHEN '24h' THEN INTERVAL '24 hours'
              WHEN '7d' THEN INTERVAL '7 days'
              WHEN '30d' THEN INTERVAL '30 days'
              WHEN '365d' THEN INTERVAL '365 days'
            END)
          ORDER BY "documentType", "documentId",
            "embedding" <=> CAST($1 AS extensions.vector(384)) ASC
        )
        SELECT * FROM ranked_chunks
        WHERE "similarity" >= $3
        ORDER BY "similarity" DESC, "publishedAt" DESC
        LIMIT $2
      `,
      vector,
      candidateLimit,
      0.86,
      formats,
      category,
      dateFrom,
      dateTo,
      documentType,
      dateRange,
    )) as RankedChunk[];
    semanticRows.push(...rows);
  } catch (error) {
    // Keyword search remains available if the local model or vector query fails.
    console.error("Semantic search unavailable:", error);
  }

  let merged = rrfMerge(keywordRows, semanticRows);

  const entitlements = await getAccessEntitlements(filters.userId ?? null);
  merged = merged.filter((row) => {
    if (row.documentType === "ARTICLE") return row.accessLevel === "PUBLIC";
    if (row.accessLevel === "PUBLIC") return true;
    if (row.accessLevel === "SUBSCRIBER") return entitlements.subscriber;
    if (row.accessLevel === "PAID") {
      return entitlements.paidResearchIds.has(row.documentId);
    }
    return false;
  });

  if (filters.author) {
    const author = filters.author.toLowerCase();
    merged = merged.filter((row) => row.authorName.toLowerCase().includes(author));
  }
  if (filters.dateFrom) {
    const filterDateFrom = validDate(filters.dateFrom);
    if (filterDateFrom) {
      merged = merged.filter(
        (row) => row.publishedAt !== null && row.publishedAt >= filterDateFrom,
      );
    }
  }
  if (filters.dateTo) {
    const filterDateTo = validDate(filters.dateTo);
    if (filterDateTo) {
      merged = merged.filter(
        (row) => row.publishedAt !== null && row.publishedAt <= filterDateTo,
      );
    }
  }

  if (filters.sortBy === "newest") {
    merged.sort(
      (left, right) =>
        (right.publishedAt?.getTime() ?? 0) - (left.publishedAt?.getTime() ?? 0),
    );
  }

  const total = merged.length;
  const start = (page - 1) * limit;
  const paged = merged.slice(start, start + limit);
  const articleIds = paged
    .filter((row) => row.documentType === "ARTICLE")
    .map((row) => row.documentId);
  const researchIds = paged
    .filter((row) => row.documentType === "RESEARCH")
    .map((row) => row.documentId);
  const [articles, researches] = await Promise.all([
    articleIds.length
      ? prisma.article.findMany({
          where: { id: { in: articleIds } },
          select: {
            id: true,
            cover: { select: { url: true, alt: true } },
            media: {
              where: { media: { kind: "IMAGE" } },
              orderBy: { sortOrder: "asc" },
              take: 1,
              select: { media: { select: { url: true, alt: true } } },
            },
          },
        })
      : Promise.resolve([]),
    researchIds.length
      ? prisma.research.findMany({
          where: { id: { in: researchIds } },
          select: {
            id: true,
            cover: { select: { url: true, alt: true } },
          },
        })
      : Promise.resolve([]),
  ]);
  const articleMedia = new Map(articles.map((article) => [article.id, article]));
  const researchMedia = new Map(researches.map((research) => [research.id, research]));

  return {
    total,
    items: paged.map((row) => ({
      id: row.documentId,
      type: row.documentType === "ARTICLE" ? "article" : "research",
      title: row.title,
      summary: row.summary,
      category: row.categoryName,
      author: row.authorName,
      url: row.url,
      publishedAt: row.publishedAt?.toISOString() ?? null,
      relevanceScore: row.rank ?? 0,
      accessLevel: row.accessLevel,
      thumbnailUrl:
        (row.documentType === "ARTICLE"
          ? articleMedia.get(row.documentId)?.cover?.url ??
            articleMedia.get(row.documentId)?.media[0]?.media.url
          : researchMedia.get(row.documentId)?.cover?.url) ?? "/og-default.png",
      thumbnailAlt:
        (row.documentType === "ARTICLE"
          ? articleMedia.get(row.documentId)?.cover?.alt ??
            articleMedia.get(row.documentId)?.media[0]?.media.alt
          : researchMedia.get(row.documentId)?.cover?.alt) ?? row.title,
      format:
        row.documentType === "ARTICLE"
          ? row.articleFormat
          : "STANDARD",
    })),
  };
}
