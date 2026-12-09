import "dotenv/config";
import { prisma } from "../../src/lib/prisma";
import { evaluatePublishGate } from "../../src/lib/publish";

// `npm run news:publish-bulk -- [--category nasional] [--limit 500] [--dry-run]`
//
// One-off bulk publish for the AI-drafted backfill (user-approved override of
// the ≥2-outlet gate in src/lib/publish.ts, which stays intact for the normal
// editorial/scheduled path). Still enforced: non-empty body (≥200 chars of
// plain text) and no placeholder phrases. Single-outlet articles publish with
// the override recorded on their ArticlePublishLog row; multi-outlet ones log
// the gate result normally. publishedAt is anchored to the source story time
// (+3h to the rewrite) so the archive stays chronological, never future-dated.

function flagValue(argv: string[], name: string): string | undefined {
  const direct = argv.find((arg) => arg.startsWith(`${name}=`));
  if (direct) return direct.slice(name.length + 1);
  const index = argv.indexOf(name);
  return index >= 0 ? argv[index + 1] : undefined;
}

async function main() {
  const argv = process.argv.slice(2);
  const dryRun = argv.includes("--dry-run");
  const categorySlug = flagValue(argv, "--category");
  const limitRaw = Number(flagValue(argv, "--limit") ?? 1000);
  const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.trunc(limitRaw) : 1000;

  const drafts = await prisma.article.findMany({
    where: {
      status: "DRAFT",
      deletedAt: null,
      ...(categorySlug ? { category: { slug: categorySlug } } : {}),
    },
    orderBy: [{ originalPublishedAt: "asc" }, { createdAt: "asc" }],
    take: limit,
    select: {
      id: true,
      slug: true,
      title: true,
      contentText: true,
      deletedAt: true,
      originalPublishedAt: true,
      createdAt: true,
      sources: { select: { outletName: true, title: true, excerpt: true } },
    },
  });

  console.log(
    `[publish-bulk] ${drafts.length} draft ditargetkan${dryRun ? " (DRY-RUN)" : ""}${categorySlug ? ` kategori ${categorySlug}` : ""}…`,
  );

  const now = Date.now();
  let published = 0;
  let blocked = 0;

  for (const article of drafts) {
    const gate = evaluatePublishGate(article);
    const hardBlocks = gate.reasons.filter(
      (reason) => !reason.startsWith("Sumber independen baru"),
    );
    if (hardBlocks.length > 0) {
      blocked += 1;
      console.error(`  ✗ BLOCKED ${article.slug}: ${hardBlocks.join(" ")}`);
      continue;
    }

    const anchor = article.originalPublishedAt
      ? article.originalPublishedAt.getTime() + 3 * 60 * 60 * 1000
      : now;
    const publishedAt = new Date(Math.min(anchor, now));

    if (dryRun) {
      console.log(
        `  [dry-run] ${article.slug} → PUBLISHED ${publishedAt.toISOString()} (gate: ${gate.ok ? "lolos" : "override single-source"})`,
      );
      published += 1;
      continue;
    }

    // Sequential writes: the transaction-mode pooler rejects interactive
    // transactions intermittently (see generate-draft.ts).
    await prisma.article.update({
      where: { id: article.id },
      data: { status: "PUBLISHED", publishedAt },
    });
    await prisma.articlePublishLog.create({
      data: {
        articleId: article.id,
        outcome: "PUBLISHED",
        errorMessage: gate.ok
          ? gate.warnings.length
            ? gate.warnings.join(" ")
            : null
          : `Bulk override (disetujui editor): sumber independen ${gate.outletCount} < 2. ${gate.warnings.join(" ")}`.trim(),
      },
    });
    published += 1;
    console.log(
      `  ✓ PUBLISHED ${article.slug} (${publishedAt.toISOString().slice(0, 10)}${gate.ok ? "" : ", single-source override"})`,
    );
  }

  console.log(`\n[publish-bulk] Selesai. Terbit: ${published}, diblokir: ${blocked}.`);
}

main()
  .catch((error: unknown) => {
    console.error("[publish-bulk] Gagal:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
