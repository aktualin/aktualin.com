import "dotenv/config";
import { prisma } from "../../src/lib/prisma";
import { BudgetExhaustedError } from "../../src/lib/ai/client";
import {
  DraftGenerationError,
  generateDraftForCandidate,
} from "../../src/lib/news/generate-draft";
import { NEWS_CATEGORY_SLUGS } from "../../src/lib/news/types";

// `npm run news:generate -- [--per-category 2] [--dry-run] [--category ekonomi] [--model <id>] [--min-sources 2]`
// `npm run news:generate -- --candidate-ids <id1,id2> [--allow-single-source] [--model <id>]`
//   Targeted mode: generate exactly those candidates (editorial override path,
//   e.g. gaya-hidup single-source drafts flagged NEEDS_REVIEW).
//
// Batch wrapper over src/lib/news/generate-draft.ts: picks the best eligible
// candidates per category (≥2 independent outlets) and turns each into a
// DRAFT article. Budget exhaustion parks the run (PAUSED_BUDGET) and stops
// cleanly — rerun after topping up / switching provider in /admin/ai.

function flagValue(argv: string[], name: string): string | undefined {
  const direct = argv.find((arg) => arg.startsWith(`${name}=`));
  if (direct) return direct.slice(name.length + 1);
  const index = argv.indexOf(name);
  return index >= 0 ? argv[index + 1] : undefined;
}

interface Options {
  perCategory: number;
  minSources: number;
  categories: string[];
  dryRun: boolean;
  model?: string;
  candidateIds?: string[];
  allowSingleSource: boolean;
}

function parseOptions(argv: string[]): Options {
  const perCategoryRaw = Number(flagValue(argv, "--per-category") ?? 2);
  const minSourcesRaw = Number(flagValue(argv, "--min-sources") ?? 2);
  const category = flagValue(argv, "--category");
  return {
    perCategory:
      Number.isFinite(perCategoryRaw) && perCategoryRaw > 0 ? Math.trunc(perCategoryRaw) : 2,
    minSources:
      Number.isFinite(minSourcesRaw) && minSourcesRaw > 0 ? Math.trunc(minSourcesRaw) : 2,
    categories: category ? [category] : [...NEWS_CATEGORY_SLUGS],
    dryRun: argv.includes("--dry-run"),
    model: flagValue(argv, "--model"),
    candidateIds: flagValue(argv, "--candidate-ids")
      ?.split(",")
      .map((id) => id.trim())
      .filter(Boolean),
    allowSingleSource: argv.includes("--allow-single-source"),
  };
}

async function main() {
  const options = parseOptions(process.argv.slice(2));

  const author =
    (await prisma.user.findFirst({
      where: { role: "ADMIN" },
      orderBy: { createdAt: "asc" },
      select: { id: true, email: true },
    })) ??
    (await prisma.user.findFirst({
      where: { role: { in: ["WRITER", "REVIEWER"] } },
      orderBy: { createdAt: "asc" },
      select: { id: true, email: true },
    }));
  if (!author) {
    throw new Error(
      "Tidak ada akun ADMIN/WRITER untuk menjadi author draft AI. Buat user dulu (npm run user:admin).",
    );
  }

  console.log(`[generate] author draft: ${author.email}`);
  console.log(
    `[generate] target: ${options.perCategory}/kategori × ${options.categories.length} kategori, min. ${options.minSources} sumber${options.model ? `, model ${options.model}` : ""}${options.dryRun ? " (DRY-RUN — tanpa panggilan LLM)" : ""}`,
  );

  let created = 0;
  let skipped = 0;
  let budgetStopped = false;

  // Targeted mode: exact candidates, no batch selection. Combined with
  // --allow-single-source this is the documented gaya-hidup exception path.
  if (options.candidateIds && options.candidateIds.length > 0) {
    console.log(
      `[generate] mode kandidat langsung: ${options.candidateIds.length} id${options.allowSingleSource ? " (single-source override AKTIF — draft ditandai NEEDS_REVIEW)" : ""}`,
    );
    for (const candidateId of options.candidateIds) {
      if (budgetStopped) {
        skipped += 1;
        continue;
      }
      const label = candidateId;
      if (options.dryRun) {
        console.log(`  [dry-run] kandidat ${label}`);
        created += 1;
        continue;
      }
      try {
        const result = await generateDraftForCandidate({
          candidateId,
          authorId: author.id,
          model: options.model,
          minSources: options.minSources,
          allowSingleSource: options.allowSingleSource,
        });
        created += 1;
        console.log(
          `  ✓ draft ${result.slug} (DRAFT, ${result.totalTokens} token, $${result.costUsd.toFixed(4)}${result.singleSourceException ? ", SINGLE_SOURCE → NEEDS_REVIEW" : ""})`,
        );
      } catch (error) {
        if (error instanceof BudgetExhaustedError) {
          budgetStopped = true;
          console.error(`[generate] Budget habis — run diparkir (PAUSED_BUDGET): ${error.message}`);
          skipped += 1;
          continue;
        }
        skipped += 1;
        console.error(
          `  ✗ gagal untuk kandidat ${label}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
    console.log(`\n[generate] Selesai. Draft dibuat: ${created}, dilewati/gagal: ${skipped}.`);
    if (budgetStopped) process.exitCode = 1;
    return;
  }

  for (const slug of options.categories) {
    const category = await prisma.category.findUnique({
      where: { slug },
      select: { id: true, name: true },
    });
    if (!category) {
      console.warn(`[generate] Kategori ${slug} tidak ditemukan di DB, dilewati.`);
      continue;
    }

    const candidates = await prisma.newsCandidate.findMany({
      where: {
        categorySlug: slug,
        status: { in: ["NEW", "VERIFIED"] },
        article: { is: null },
      },
      include: { sources: { select: { outletName: true } } },
      orderBy: [{ trendingScore: "desc" }, { relevanceScore: "desc" }, { publishedAt: "desc" }],
      // Scan wide: only ~18% of clusters carry ≥2 outlets, so a narrow top-N
      // pool can miss a category entirely.
      take: Math.max(options.perCategory * 10, 100),
    });

    const eligible = candidates.filter((candidate) => {
      const outlets = new Set(candidate.sources.map((s) => s.outletName.toLowerCase()));
      return outlets.size >= options.minSources;
    });
    const ineligible = candidates.length - eligible.length;
    if (ineligible > 0) {
      console.log(
        `[generate] ${slug}: ${ineligible} kandidat dilewati (sumber independen < ${options.minSources})`,
      );
    }

    const picked = eligible.slice(0, options.perCategory);
    if (picked.length === 0) {
      console.warn(`[generate] ${slug}: tidak ada kandidat layak untuk ${options.perCategory} draft.`);
      continue;
    }

    for (const candidate of picked) {
      const title = (candidate.editorialTitle?.trim() || candidate.originalTitle).trim();
      console.log(`[generate] ${slug} — kandidat: ${title}`);

      if (options.dryRun) {
        console.log(`  [dry-run] sumber: ${candidate.sources.map((s) => s.outletName).join(", ")}`);
        created += 1;
        continue;
      }
      if (budgetStopped) {
        skipped += 1;
        continue;
      }

      try {
        const result = await generateDraftForCandidate({
          candidateId: candidate.id,
          authorId: author.id,
          model: options.model,
          minSources: options.minSources,
        });
        created += 1;
        console.log(
          `  ✓ draft ${result.slug} (DRAFT, ${result.totalTokens} token, $${result.costUsd.toFixed(4)})`,
        );
      } catch (error) {
        if (error instanceof BudgetExhaustedError) {
          budgetStopped = true;
          skipped += 1;
          console.error(`[generate] Budget habis — run diparkir (PAUSED_BUDGET): ${error.message}`);
          console.error(
            "[generate] Isi ulang kredit / ganti key di /admin/ai lalu jalankan ulang; kandidat yang belum dibuat tetap NEW.",
          );
          continue;
        }
        skipped += 1;
        const message =
          error instanceof DraftGenerationError || error instanceof Error
            ? error.message
            : String(error);
        console.error(`  ✗ gagal untuk "${title}": ${message}`);
      }
    }
  }

  console.log(`\n[generate] Selesai. Draft dibuat: ${created}, dilewati/gagal: ${skipped}.`);
  if (budgetStopped) {
    console.error("[generate] Berhenti karena budget. Lihat /admin/ai untuk status run dan resume.");
    process.exitCode = 1;
  }
}

main()
  .catch((error: unknown) => {
    console.error("[generate] Gagal:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
