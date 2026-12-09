import { prisma } from "@/lib/prisma";

// Publication gate + due-article publisher (Fase 11).
//
// The normal path is editor review → SCHEDULED → this module (driven by
// /api/cron/publish via pg_cron/pg_net or Vercel Cron). The database fallback
// in prisma/migrations/20261209150000_publish_cron applies the same
// two-source rule in pure SQL when the HTTP path is unavailable.
//
// Gate (blocking):
//  - article not deleted, body not empty
//  - ≥2 independent outlets among ArticleSource rows
//  - no placeholder/forbidden phrases in title or body
// Numeric claims are *traced* against the frozen sources (outlet, headline,
// excerpt) and recorded as warnings on the publish log — a purely mechanical
// block would false-positive on derived figures (sums, percentages, rounded
// conversions), so an untraced number surfaces for a human instead of
// silently publishing or silently blocking.

const FORBIDDEN_PHRASES = [
  "lorem ipsum",
  "sebagai model bahasa",
  "as an ai language",
  "todo:",
  "[tbd",
  "teks contoh",
  "xxx xxx",
];

export interface PublishGateResult {
  ok: boolean;
  reasons: string[];
  warnings: string[];
  outletCount: number;
}

function digitTokens(text: string): string[] {
  return text.match(/\d+(?:[.,]\d+)*/g) ?? [];
}

interface GateArticle {
  title: string;
  contentText: string;
  deletedAt: Date | null;
  sources: ArticleSourceLike[];
}

interface ArticleSourceLike {
  outletName: string;
  title: string;
  excerpt: string | null;
}

export function evaluatePublishGate(article: GateArticle): PublishGateResult {
  const reasons: string[] = [];
  const warnings: string[] = [];
  const outlets = new Set(article.sources.map((s) => s.outletName.toLowerCase()));
  const haystack = `${article.title}\n${article.contentText}`.toLowerCase();

  if (article.deletedAt) reasons.push("Artikel sudah dihapus (soft-delete).");
  if (article.contentText.trim().length < 200) {
    reasons.push("Isi artikel terlalu pendek untuk diterbitkan.");
  }
  if (outlets.size < 2) {
    reasons.push(
      `Sumber independen baru ${outlets.size}; publikasi mensyaratkan minimal 2 media berbeda.`,
    );
  }
  for (const phrase of FORBIDDEN_PHRASES) {
    if (haystack.includes(phrase)) {
      reasons.push(`Mengandung frasa terlarang/placeholder: "${phrase}".`);
      break;
    }
  }

  // Trace numeric tokens back to the frozen sources. Years and times are so
  // common (and so often derived from dates) that they are traced too, but
  // only surfaced as warnings.
  const sourceText = article.sources
    .map((s) => `${s.outletName} ${s.title} ${s.excerpt ?? ""}`)
    .join("\n")
    .toLowerCase();
  const untraced = [...new Set(digitTokens(article.contentText))]
    .filter((token) => !sourceText.includes(token.toLowerCase()))
    .slice(0, 8);
  if (untraced.length > 0) {
    warnings.push(
      `Angka tanpa padanan eksplisit di sumber (periksa sebelum terbit): ${untraced.join(", ")}.`,
    );
  }

  return { ok: reasons.length === 0, reasons, warnings, outletCount: outlets.size };
}

export interface PublishDueResult {
  articleId: string;
  slug: string;
  outcome: "PUBLISHED" | "BLOCKED";
  reasons: string[];
  warnings: string[];
}

export interface PublishDueOptions {
  limit?: number;
  cronRunId?: string | null;
  /** When true, evaluate gates but write nothing (admin preview/testing). */
  dryRun?: boolean;
  now?: Date;
}

export async function publishDueArticles(
  options: PublishDueOptions = {},
): Promise<PublishDueResult[]> {
  const now = options.now ?? new Date();
  const limit = Math.min(50, Math.max(1, options.limit ?? 20));
  const cronRunId = options.cronRunId ?? null;

  const due = await prisma.article.findMany({
    where: {
      status: "SCHEDULED",
      scheduledAt: { lte: now },
      deletedAt: null,
    },
    orderBy: { scheduledAt: "asc" },
    take: limit,
    select: {
      id: true,
      slug: true,
      title: true,
      contentText: true,
      deletedAt: true,
      scheduledAt: true,
      sources: { select: { outletName: true, title: true, excerpt: true } },
    },
  });

  const results: PublishDueResult[] = [];

  for (const article of due) {
    const gate = evaluatePublishGate(article);

    if (!gate.ok) {
      if (!options.dryRun) {
        await prisma.$transaction([
          prisma.article.update({
            where: { id: article.id },
            // Back to review so an editor (not a cron loop) decides what's next.
            data: { status: "IN_REVIEW" },
          }),
          prisma.articlePublishLog.create({
            data: {
              articleId: article.id,
              outcome: "BLOCKED",
              errorCode: "PUBLISH_GATE",
              errorMessage: gate.reasons.join(" "),
              cronRunId,
            },
          }),
        ]);
      }
      results.push({
        articleId: article.id,
        slug: article.slug,
        outcome: "BLOCKED",
        reasons: gate.reasons,
        warnings: gate.warnings,
      });
      continue;
    }

    if (!options.dryRun) {
      await prisma.$transaction([
        prisma.article.update({
          where: { id: article.id },
          data: { status: "PUBLISHED", publishedAt: now },
        }),
        prisma.articlePublishLog.create({
          data: {
            articleId: article.id,
            outcome: "PUBLISHED",
            errorMessage: gate.warnings.length ? gate.warnings.join(" ") : null,
            cronRunId,
          },
        }),
      ]);
    }
    results.push({
      articleId: article.id,
      slug: article.slug,
      outcome: "PUBLISHED",
      reasons: [],
      warnings: gate.warnings,
    });
  }

  return results;
}
