import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { markdownToPlainText } from "../src/lib/markdown/plain-text";
import { chunkText, contentHash, normalizeSearchText } from "../src/lib/search/chunking";
import { generateEmbeddings } from "../src/lib/search/embeddings";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

type DocumentType = "ARTICLE" | "RESEARCH";

async function main() {
  const args = process.argv.slice(2);
  const limitIndex = args.indexOf("--limit");
  const limit = limitIndex >= 0 ? Math.min(50, Number(args[limitIndex + 1] || 8)) : 8;

  const [articles, researches] = await Promise.all([
    prisma.article.findMany({ select: { id: true } }),
    prisma.research.findMany({ select: { id: true } }),
  ]);
  await prisma.searchIndexJob.createMany({
    data: [
      ...articles.map((article) => ({
        documentType: "ARTICLE" as const,
        documentId: article.id,
        contentHash: "",
        status: "PENDING" as const,
        nextAttemptAt: new Date(),
      })),
      ...researches.map((research) => ({
        documentType: "RESEARCH" as const,
        documentId: research.id,
        contentHash: "",
        status: "PENDING" as const,
        nextAttemptAt: new Date(),
      })),
    ],
    skipDuplicates: true,
  });

  const jobs = await prisma.searchIndexJob.findMany({
    where: {
      status: { in: ["PENDING", "FAILED", "OUTDATED"] },
      nextAttemptAt: { lte: new Date() },
    },
    orderBy: { nextAttemptAt: "asc" },
    take: limit,
  });

  console.log(`Processing ${jobs.length} search indexing job(s)...`);

  for (const job of jobs) {
    await prisma.searchIndexJob.update({
      where: { id: job.id },
      data: { status: "RUNNING", attempts: { increment: 1 }, startedAt: new Date() },
    });

    try {
      if (job.documentType === "ARTICLE") {
        const article = await prisma.article.findUnique({
          where: { id: job.documentId },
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

        if (!article) {
          await prisma.searchChunk.deleteMany({ where: { documentType: "ARTICLE", documentId: job.documentId } });
          await prisma.searchIndexJob.update({
            where: { id: job.id },
            data: { status: "SUCCEEDED", completedAt: new Date(), lastError: null },
          });
          continue;
        }

        const published =
          article.status === "PUBLISHED" &&
          article.publishedAt !== null &&
          article.publishedAt <= new Date();

        if (!published) {
          await prisma.searchChunk.deleteMany({ where: { documentType: "ARTICLE", documentId: job.documentId } });
          await prisma.searchIndexJob.update({
            where: { id: job.id },
            data: { status: "SUCCEEDED", completedAt: new Date(), lastError: null },
          });
          continue;
        }

        const sourceText = normalizeSearchText(
          `${article.title}\n\n${article.summary}\n\n${article.contentText || markdownToPlainText(article.content)}`,
        );
        await indexChunks({
          type: "ARTICLE",
          id: article.id,
          articleId: article.id,
          title: article.title,
          summary: article.summary,
          sourceText,
          categoryName: article.category.name,
          authorName: article.author.name,
          publishedAt: article.publishedAt as Date,
          url: `/artikel/${article.slug}`,
          accessLevel: "PUBLIC",
          articleFormat: article.format,
        });
      } else {
        const research = await prisma.research.findUnique({
          where: { id: job.documentId },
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

        if (!research) {
          await prisma.searchChunk.deleteMany({ where: { documentType: "RESEARCH", documentId: job.documentId } });
          await prisma.searchIndexJob.update({
            where: { id: job.id },
            data: { status: "SUCCEEDED", completedAt: new Date(), lastError: null },
          });
          continue;
        }

        const published =
          research.status === "PUBLISHED" &&
          research.publishedAt !== null &&
          research.publishedAt <= new Date();

        if (!published) {
          await prisma.searchChunk.deleteMany({ where: { documentType: "RESEARCH", documentId: job.documentId } });
          await prisma.searchIndexJob.update({
            where: { id: job.id },
            data: { status: "SUCCEEDED", completedAt: new Date(), lastError: null },
          });
          continue;
        }

        const sourceText = normalizeSearchText(
          `${research.title}\n\n${research.summary}\n\n${research.description}\n\n${research.contentText || markdownToPlainText(research.content)}`,
        );
        await indexChunks({
          type: "RESEARCH",
          id: research.id,
          researchId: research.id,
          title: research.title,
          summary: research.summary,
          sourceText,
          categoryName: research.category.name,
          authorName: research.author.name,
          publishedAt: research.publishedAt as Date,
          url: `/research/${research.slug}`,
          accessLevel: research.access,
          articleFormat: "STANDARD",
        });
      }

      await prisma.searchIndexJob.update({
        where: { id: job.id },
        data: { status: "SUCCEEDED", completedAt: new Date(), lastError: null },
      });
    } catch (error) {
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
      console.error(`Failed job ${job.id}: ${message}`);
    }
  }

  await prisma.$disconnect();
}

interface ChunkSource {
  type: DocumentType;
  id: string;
  articleId?: string;
  researchId?: string;
  title: string;
  summary: string;
  sourceText: string;
  categoryName: string;
  authorName: string;
  publishedAt: Date;
  url: string;
  accessLevel: "PUBLIC" | "SUBSCRIBER" | "PAID";
  articleFormat: "STANDARD" | "PHOTO" | "VIDEO" | "INFOGRAPHIC" | "COLUMN";
}

async function indexChunks(source: ChunkSource) {
  const chunks = chunkText(source.sourceText);
  if (chunks.length === 0) {
    await prisma.searchChunk.deleteMany({
      where: { documentType: source.type, documentId: source.id },
    });
    return;
  }

  const embeddings = await generateEmbeddings(
    chunks.map((chunk) =>
      normalizeSearchText(
        `${source.title}\n${source.summary}\n${chunk.section ?? ""}\n${chunk.content}`,
      ),
    ),
  );

  await prisma.searchChunk.deleteMany({
    where: { documentType: source.type, documentId: source.id },
  });
  await prisma.searchChunk.createMany({
    data: chunks.map((chunk, chunkIndex) => ({
      documentType: source.type,
      documentId: source.id,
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
    where: { documentType: source.type, documentId: source.id },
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
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
