import "dotenv/config";
import { prisma } from "../../src/lib/prisma";
import { attachCoverForArticle } from "../../src/lib/news/cover";

// `npm run news:images -- [--limit 18] [--force] [--dry-run] [--offset 0]`
// Passes are independent: --offset/--limit slices (same createdAt order) let
// several processes cover disjoint drafts in parallel.

function flagValue(argv: string[], name: string): string | undefined {
  const direct = argv.find((arg) => arg.startsWith(`${name}=`));
  if (direct) return direct.slice(name.length + 1);
  const index = argv.indexOf(name);
  return index >= 0 ? argv[index + 1] : undefined;
}

async function main() {
  const argv = process.argv.slice(2);
  const limitRaw = Number(flagValue(argv, "--limit") ?? 18);
  const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.trunc(limitRaw) : 18;
  const force = argv.includes("--force");
  const dryRun = argv.includes("--dry-run");
  const onlySlug = flagValue(argv, "--slug");
  const offsetRaw = Number(flagValue(argv, "--offset") ?? 0);
  const offset = Number.isFinite(offsetRaw) && offsetRaw > 0 ? Math.trunc(offsetRaw) : 0;

  const articles = await prisma.article.findMany({
    where: {
      status: "DRAFT",
      aiAssisted: true,
      ...(force ? {} : { coverId: null }),
      ...(onlySlug ? { slug: onlySlug } : {}),
    },
    orderBy: { createdAt: "asc" },
    skip: offset,
    take: limit,
    select: { id: true, slug: true, title: true, coverId: true, category: { select: { slug: true } } },
  });

  console.log(`[images] ${articles.length} draft ditargetkan${dryRun ? " (DRY-RUN)" : ""}…`);
  if (articles.length === 0) {
    console.log("[images] Tidak ada draft AI tanpa cover. Jalankan npm run news:generate dulu.");
    return;
  }

  let done = 0;
  let failed = 0;

  for (const article of articles) {
    const result = await attachCoverForArticle(prisma, article, { dryRun });
    if (result.ok) {
      done += 1;
      console.log(`  ✓ ${article.slug} ← ${result.source ?? ""} ${result.handle ? `(${result.handle})` : ""} ${result.reason ?? ""}`);
    } else {
      failed += 1;
      console.error(`  ✗ ${article.slug}: ${result.reason ?? "gagal"}`);
    }
  }

  console.log(`\n[images] Selesai. Berhasil: ${done}, gagal/dilewati: ${failed}.`);
}

main()
  .catch((error: unknown) => {
    console.error("[images] Gagal:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
