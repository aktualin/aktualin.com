import "server-only";
import { prisma } from "@/lib/prisma";
import { markdownToPlainText } from "@/lib/markdown/plain-text";
import { chunkText, contentHash, normalizeSearchText } from "./chunking";
import { generateEmbeddings } from "./embeddings";

export type SearchDocumentType = "ARTICLE" | "RESEARCH";

export interface IndexSource {
  type: SearchDocumentType;
  id: string;
  title: string;
  summary: string;
  contentText: string;
  status: "PUBLISHED" | "DRAFT" | "IN_REVIEW" | "SCHEDULED" | "ARCHIVED";
  publishedAt: Date | null;
  categoryName: string;
  authorName: string;
  articleFormat: "STANDARD" | "PHOTO" | "VIDEO" | "INFOGRAPHIC" | "COLUMN";
  url: string;
  accessLevel: "PUBLIC" | "SUBSCRIBER" | "PAID";
  articleId?: string;
  researchId?: string;
}

function documentHash(source: IndexSource): string {
  return contentHash(
    JSON.stringify({
      title: source.title,
      summary: source.summary,
      content: source.contentText,
      status: source.status,
      access: source.accessLevel,
      category: source.categoryName,
      author: source.authorName,
      articleFormat: source.articleFormat,
      publishedAt: source.publishedAt?.toISOString() ?? null,
    }),
  );
}

export async function enqueueSearchIndex(
  type: SearchDocumentType,
  id: string,
): Promise<void> {
  const source = await getIndexSource(type, id);
  if (!source) return;

  const hash = documentHash(source);
  await prisma.searchIndexJob.upsert({
    where: { documentType_documentId: { documentType: type, documentId: id } },
    create: {
      documentType: type,
      documentId: id,
      contentHash: hash,
      status: "PENDING",
      attempts: 0,
      nextAttemptAt: new Date(),
    },
    update: {
      contentHash: hash,
      status: "PENDING",
      lastError: null,
      nextAttemptAt: new Date(),
    },
  });
}

export async function getIndexSource(
  type: SearchDocumentType,
  id: string,
): Promise<IndexSource | null> {
  if (type === "ARTICLE") {
    const row = await prisma.article.findUnique({
      where: { id },
      select: {
        id: true,
        slug: true,
        title: true,
        summary: true,
        content: true,
        contentText: true,
        status: true,
        format: true,
        publishedAt: true,
        category: { select: { name: true } },
        author: { select: { name: true } },
      },
    });
    if (!row) return null;
    return {
      type,
      id,
      title: row.title,
      summary: row.summary,
      contentText: normalizeSearchText(row.contentText || markdownToPlainText(row.content)),
      status: row.status,
      publishedAt: row.publishedAt,
      categoryName: row.category.name,
      authorName: row.author.name,
      articleFormat: row.format,
      url: `/artikel/${row.slug}`,
      accessLevel: "PUBLIC",
      articleId: row.id,
    };
  }

  const row = await prisma.research.findUnique({
    where: { id },
    select: {
      id: true,
      slug: true,
      title: true,
      summary: true,
      description: true,
      content: true,
      contentText: true,
      status: true,
      access: true,
      publishedAt: true,
      category: { select: { name: true } },
      author: { select: { name: true } },
    },
  });
  if (!row) return null;
  return {
    type,
    id,
    title: row.title,
    summary: `${row.summary}\n\n${row.description}`.trim(),
    contentText: normalizeSearchText(
      row.contentText || markdownToPlainText(row.content),
    ),
    status: row.status,
    publishedAt: row.publishedAt,
    categoryName: row.category.name,
    authorName: row.author.name,
    articleFormat: "STANDARD",
    url: `/research/${row.slug}`,
    accessLevel: row.access,
    researchId: row.id,
  };
}

export async function processSearchIndexJobs(limit = 8): Promise<{
  processed: number;
  succeeded: number;
  failed: number;
}> {
  const jobs = await prisma.searchIndexJob.findMany({
    where: {
      status: { in: ["PENDING", "FAILED", "OUTDATED"] },
      nextAttemptAt: { lte: new Date() },
    },
    orderBy: { nextAttemptAt: "asc" },
    take: limit,
  });

  let succeeded = 0;
  let failed = 0;

  for (const job of jobs) {
    await prisma.searchIndexJob.update({
      where: { id: job.id },
      data: { status: "RUNNING", attempts: { increment: 1 }, startedAt: new Date() },
    });

    try {
      const source = await getIndexSource(job.documentType, job.documentId);
      if (!source) {
        await prisma.searchChunk.deleteMany({
          where: { documentType: job.documentType, documentId: job.documentId },
        });
        await prisma.searchIndexJob.update({
          where: { id: job.id },
          data: {
            status: "SUCCEEDED",
            lastError: null,
            completedAt: new Date(),
          },
        });
        succeeded += 1;
        continue;
      }

      const isPublished =
        source.status === "PUBLISHED" &&
        source.publishedAt !== null &&
        source.publishedAt <= new Date();

      if (!isPublished) {
        await prisma.searchChunk.deleteMany({
          where: { documentType: job.documentType, documentId: job.documentId },
        });
        await prisma.searchIndexJob.update({
          where: { id: job.id },
          data: {
            status: "SUCCEEDED",
            lastError: null,
            completedAt: new Date(),
          },
        });
        succeeded += 1;
        continue;
      }

      const chunks = chunkText(
        `${source.title}\n\n${source.summary}\n\n${source.contentText}`,
      );
      if (chunks.length === 0) {
        await prisma.searchChunk.deleteMany({
          where: { documentType: job.documentType, documentId: job.documentId },
        });
        await prisma.searchIndexJob.update({
          where: { id: job.id },
          data: {
            status: "SUCCEEDED",
            lastError: null,
            completedAt: new Date(),
          },
        });
        succeeded += 1;
        continue;
      }

      const texts = chunks.map((chunk) =>
        normalizeSearchText(
          `${source.title}\n${source.summary}\n${chunk.section ?? ""}\n${chunk.content}`,
        ),
      );
      const embeddings = await generateEmbeddings(texts);

      const existingHashes = await prisma.searchChunk.findMany({
        where: { documentType: job.documentType, documentId: job.documentId },
        select: {
          chunkIndex: true,
          contentHash: true,
          embeddingStatus: true,
          articleFormat: true,
        },
      });
      const unchanged =
        existingHashes.length === chunks.length &&
        existingHashes.every((existing) => {
          const chunk = chunks[existing.chunkIndex];
          return (
            chunk &&
            existing.contentHash === contentHash(chunk.content) &&
            existing.articleFormat === source.articleFormat &&
            existing.embeddingStatus === "SUCCEEDED"
          );
        });

      if (unchanged) {
        await prisma.searchIndexJob.update({
          where: { id: job.id },
          data: {
            status: "SUCCEEDED",
            lastError: null,
            completedAt: new Date(),
          },
        });
        succeeded += 1;
        continue;
      }

      await prisma.searchChunk.deleteMany({
        where: { documentType: job.documentType, documentId: job.documentId },
      });

      await prisma.searchChunk.createMany({
        data: chunks.map((chunk, chunkIndex) => ({
          documentType: job.documentType,
          documentId: job.documentId,
          articleId: source.articleId ?? null,
          researchId: source.researchId ?? null,
          chunkIndex,
          title: source.title,
          summary: source.summary,
          content: chunk.content,
          contentHash: contentHash(chunk.content),
          section: chunk.section,
          categoryName: source.categoryName,
          authorName: source.authorName,
          articleFormat: source.articleFormat,
          publishedAt: source.publishedAt,
          url: source.url,
          accessLevel: source.accessLevel,
          isPublished: true,
          embeddingModel: "Supabase/gte-small",
          embeddingStatus: "PENDING",
        })),
      });

      const created = await prisma.searchChunk.findMany({
        where: { documentType: job.documentType, documentId: job.documentId },
        orderBy: { chunkIndex: "asc" },
        select: { id: true },
      });

      for (let index = 0; index < created.length; index += 1) {
        const vector = `[${embeddings[index].join(",")}]`;
        await prisma.$executeRaw`
          UPDATE "SearchChunk"
          SET "embedding" = CAST(${vector} AS extensions.vector(384)),
              "embeddingStatus" = 'SUCCEEDED',
              "embeddingError" = NULL,
              "updatedAt" = CURRENT_TIMESTAMP
          WHERE "id" = ${created[index].id}
        `;
      }

      await prisma.searchIndexJob.update({
        where: { id: job.id },
        data: {
          contentHash: job.contentHash,
          status: "SUCCEEDED",
          lastError: null,
          completedAt: new Date(),
        },
      });
      succeeded += 1;
    } catch (error) {
      failed += 1;
      const message = error instanceof Error ? error.message : "Unknown indexing error";
      const retryDelay = Math.min(60 * 60 * 1000, 60 * 1000 * 2 ** Math.min(job.attempts, 6));
      await prisma.searchIndexJob.update({
        where: { id: job.id },
        data: {
          status: "FAILED",
          lastError: message.slice(0, 2000),
          nextAttemptAt: new Date(Date.now() + retryDelay),
        },
      });
    }
  }

  return { processed: jobs.length, succeeded, failed };
}
