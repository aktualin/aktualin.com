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

function rrfMerge(...lists: RankedChunk[][]): RankedChunk[] {
  const scores = new Map<string, { row: RankedChunk; score: number }>();

  for (const rows of lists) {
    rows.forEach((row, index) => {
      const key = `${row.documentType}:${row.documentId}`;
      const existing = scores.get(key);
      const score = 1 / (60 + index + 1);
      scores.set(key, {
        row: existing?.row ?? row,
        score: (existing?.score ?? 0) + score,
      });
    });
  }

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

  // Three complementary retrieval lanes (all within SearchChunk):
  //  - tsvector/plainto_tsquery for stemmed keyword relevance (English-heavy),
  //  - ILIKE on title/summary/content for literal Indonesian phrase matching
  //    (the "simple" config doesn't stem Bahasa, so this keeps title/content
  //    hits reliable even when the FTS lane misses),
  //  - pgvector similarity for semantic matches.
  // RRF merges whatever lanes return.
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

  // Literal title/summary/content match so Indonesian terms (and any exact
  // phrase the FTS parser drops) still hit.
  const titlePattern = `%${term.replace(/[%_\\]/g, "\\$&")}%`;
  const literalRows = (await prisma.$queryRawUnsafe(
    `
      WITH ranked_chunks AS (
        SELECT DISTINCT ON ("documentType", "documentId")
          "documentType", "documentId", "title", "summary", "categoryName",
          "authorName", "publishedAt", "url", "accessLevel", "articleFormat",
          (CASE
            WHEN "title" ILIKE $1 THEN 3
            WHEN "summary" ILIKE $1 THEN 2
            WHEN "section" ILIKE $1 THEN 1.5
            ELSE 1
          END)::float8 AS "rank"
        FROM "SearchChunk"
        WHERE "isPublished" = true
          AND "publishedAt" IS NOT NULL
          AND "publishedAt" <= CURRENT_TIMESTAMP
          AND (
            "title" ILIKE $1
            OR "summary" ILIKE $1
            OR "section" ILIKE $1
            OR "content" ILIKE $1
          )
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
        ORDER BY "documentType", "documentId", "rank" DESC
      )
      SELECT * FROM ranked_chunks
      ORDER BY "rank" DESC, "publishedAt" DESC
      LIMIT $2
    `,
    titlePattern,
    candidateLimit,
    formats,
    category,
    dateFrom,
    dateTo,
    documentType,
    dateRange,
  )) as RankedChunk[];

  // Fallback for articles published before search indexing existed (or jobs not
  // yet drained): query Article directly so the user never sees "no result" for
  // a title/summary that obviously exists. Matches both whole-word tokens
  // (plainto_tsquery, handles "pabrik baterai karawang" across a longer title)
  // and literal phrases (ILIKE).
  const articleFallbackRows: RankedChunk[] =
    documentType === "RESEARCH"
      ? []
      : ((await prisma.$queryRawUnsafe(
          `
            WITH doc AS (
              SELECT
                a."id" AS "documentId",
                a."title",
                a."summary",
                c."name" AS "categoryName",
                u."name" AS "authorName",
                a."publishedAt",
                ('/artikel/' || a."slug") AS "url",
                a."format" AS "articleFormat",
                to_tsvector('simple', coalesce(a."title",'') || ' ' || coalesce(a."summary",'') || ' ' || coalesce(a."contentText",'')) AS tsv
              FROM "Article" a
              JOIN "Category" c ON c."id" = a."categoryId"
              JOIN "User" u ON u."id" = a."authorId"
              WHERE a."status" = 'PUBLISHED'
                AND a."deletedAt" IS NULL
                AND a."publishedAt" IS NOT NULL
                AND a."publishedAt" <= CURRENT_TIMESTAMP
                AND (cardinality($4::text[]) = 0 OR a."format" = ANY($4::"ArticleFormat"[]))
                AND ($5::text IS NULL OR lower(c."name") = lower($5::text))
                AND ($6::timestamptz IS NULL OR a."publishedAt" >= $6::timestamptz)
                AND ($7::timestamptz IS NULL OR a."publishedAt" <= $7::timestamptz)
                AND ($8::text IS NULL OR "publishedAt" >= CURRENT_TIMESTAMP - CASE $8::text
                  WHEN '24h' THEN INTERVAL '24 hours'
                  WHEN '7d' THEN INTERVAL '7 days'
                  WHEN '30d' THEN INTERVAL '30 days'
                  WHEN '365d' THEN INTERVAL '365 days'
                END)
            )
            SELECT
              'ARTICLE'::text AS "documentType",
              "documentId", "title", "summary", "categoryName", "authorName",
              "publishedAt", "url", 'PUBLIC'::text AS "accessLevel", "articleFormat",
              (CASE
                WHEN "title" ILIKE $2 THEN 4
                WHEN tsv @@ plainto_tsquery('simple', $1) THEN 2 + ts_rank_cd(tsv, plainto_tsquery('simple', $1))
                WHEN "summary" ILIKE $2 THEN 2
                ELSE 1
              END)::float8 AS "rank"
            FROM doc
            WHERE tsv @@ plainto_tsquery('simple', $1)
               OR "title" ILIKE $2
               OR "summary" ILIKE $2
               OR EXISTS (
                 SELECT 1 FROM "Article" src
                 WHERE src."id" = doc."documentId" AND src."contentText" ILIKE $2
               )
            ORDER BY "rank" DESC, "publishedAt" DESC
            LIMIT $3
          `,
          term,
          titlePattern,
          candidateLimit,
          formats,
          category,
          dateFrom,
          dateTo,
          dateRange,
        )) as RankedChunk[]);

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

  let merged = rrfMerge(keywordRows, literalRows, articleFallbackRows, semanticRows);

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
