import "dotenv/config";
import { prisma } from "../src/lib/prisma";
import { generateEmbedding } from "../src/lib/search/embeddings";
import { unifiedSearch } from "../src/lib/search/hybrid";

async function main() {
  const embedding = await generateEmbedding("Perkembangan kecerdasan buatan di Indonesia");
  if (embedding.length !== 384) {
    throw new Error(`Expected 384 embedding values, received ${embedding.length}.`);
  }

  const exactArticle = await prisma.article.findFirst({
    where: { status: "PUBLISHED" },
    select: { title: true },
  });
  if (!exactArticle) throw new Error("No published article is available for search verification.");

  const exact = await unifiedSearch(exactArticle.title, { limit: 10 });
  if (exact.items.length === 0) throw new Error("Exact title search returned no results.");

  const semantic = await unifiedSearch("Perkembangan kecerdasan buatan di Indonesia", {
    contentType: "article",
    limit: 10,
  });
  if (semantic.items.length === 0) throw new Error("Semantic Indonesian search returned no results.");

  console.log({
    embeddingDimensions: embedding.length,
    exactTitleResult: exact.items[0].title,
    semanticResult: semantic.items[0].title,
  });

  await prisma.$disconnect();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
