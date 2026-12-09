import { prisma } from "@/lib/prisma";
import { runChat } from "@/lib/ai/client";
import { buildArticlePrompt } from "@/lib/ai/prompts";
import { markdownToPlainText } from "@/lib/markdown/plain-text";

// Shared draft-generation core used by both the batch script
// (scripts/news/generate.ts) and the /admin/kandidat "Buat draft" action.
// One candidate in → one DRAFT article out, with frozen provenance. The
// caller owns selection policy (which candidates, how many per category);
// this module enforces the per-story rules: ≥2 independent outlets unless
// explicitly overridden, anti-fabrication prompting, ArticleSource rows,
// aiAssisted marking, candidate → USED.

export class DraftGenerationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DraftGenerationError";
  }
}

export interface GenerateDraftInput {
  candidateId: string;
  authorId: string;
  /** Diagnostic override; defaults to the provider's configured model. */
  model?: string;
  /** Minimum distinct outlets required. Default 2 (Fase 6 gate). */
  minSources?: number;
  /**
   * Explicit editor override for the ≥2-outlet rule (e.g. gaya-hidup, where
   * the current ingest produced zero multi-outlet clusters). When true and
   * the candidate has exactly one outlet, the draft is still created but
   * flagged verificationStatus=NEEDS_REVIEW (candidate=SINGLE_SOURCE) and
   * the publish gate in src/lib/publish.ts keeps blocking it until a second
   * independent source is attached. Never set silently by batch selection.
   */
  allowSingleSource?: boolean;
}

export interface GenerateDraftResult {
  articleId: string;
  slug: string;
  title: string;
  model: string;
  totalTokens: number;
  costUsd: number;
  /** True when created via the documented single-source exception. */
  singleSourceException: boolean;
}

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "artikel"
  );
}

async function uniqueSlug(base: string): Promise<string> {
  let candidate = base;
  for (let n = 2; ; n += 1) {
    const clash = await prisma.article.findFirst({
      where: { slug: candidate },
      select: { id: true },
    });
    if (!clash) return candidate;
    candidate = `${base}-${n}`;
  }
}

function cleanMarkdown(raw: string): string {
  let text = raw.trim();
  // Models sometimes wrap the whole answer in a fence despite instructions.
  const fenced = /^```(?:markdown|md)?\s*\n([\s\S]*?)\n```$/.exec(text);
  if (fenced) text = fenced[1].trim();
  return text;
}

export async function generateDraftForCandidate(
  input: GenerateDraftInput,
): Promise<GenerateDraftResult> {
  const minSources = input.minSources ?? 2;

  const candidate = await prisma.newsCandidate.findUnique({
    where: { id: input.candidateId },
    include: {
      sources: {
        orderBy: { isPrimary: "desc" },
        include: { source: { select: { language: true } } },
      },
      article: { select: { id: true } },
    },
  });
  if (!candidate) throw new DraftGenerationError("Kandidat tidak ditemukan.");
  if (candidate.article) {
    throw new DraftGenerationError("Kandidat ini sudah punya artikel.");
  }
  if (candidate.status === "REJECTED") {
    throw new DraftGenerationError("Kandidat yang ditolak tidak bisa dibuat draft.");
  }

  const outlets = new Set(candidate.sources.map((s) => s.outletName.toLowerCase()));
  const singleSourceException = outlets.size < minSources;
  if (singleSourceException) {
    if (!input.allowSingleSource || outlets.size < 1) {
      throw new DraftGenerationError(
        `Sumber independen baru ${outlets.size} (dari ${candidate.sources.length} baris sumber); syarat minimal ${minSources}. Verifikasi manual dulu atau pilih kandidat lain.`,
      );
    }
  }
  const effectiveVerification = singleSourceException
    ? ("NEEDS_REVIEW" as const)
    : candidate.verification;

  const category = await prisma.category.findUnique({
    where: { slug: candidate.categorySlug },
    select: { id: true, name: true },
  });
  if (!category) {
    throw new DraftGenerationError(`Kategori "${candidate.categorySlug}" tidak ada di database.`);
  }

  const title = (candidate.editorialTitle?.trim() || candidate.originalTitle).trim();
  // Rewrite in the primary source's language (id stays id, en stays en).
  const primaryLanguage =
    candidate.sources.find((source) => source.isPrimary)?.source?.language ??
    candidate.sources[0]?.source?.language ??
    "id";
  const language: "id" | "en" = primaryLanguage.toLowerCase().startsWith("en") ? "en" : "id";
  const prompt = buildArticlePrompt(
    {
      title: candidate.originalTitle,
      editorialTitle: candidate.editorialTitle,
      summary: candidate.summary,
      categorySlug: candidate.categorySlug,
      outletName: candidate.outletName,
      publishedAt: candidate.publishedAt,
      url: candidate.url,
      topics: candidate.topics,
      language,
    },
    candidate.sources.map((source) => ({
      outletName: source.outletName,
      title: source.title,
      url: source.url,
      excerpt: source.excerpt,
      publishedAt: source.publishedAt,
      isPrimary: source.isPrimary,
    })),
  );

  const result = await runChat({
    kind: "article-draft",
    model: input.model,
    candidateId: candidate.id,
    totalItems: 1,
    maxTokens: 4096,
    temperature: 0.4,
    messages: [
      { role: "system", content: prompt.system },
      { role: "user", content: prompt.user },
    ],
  });

  const content = cleanMarkdown(result.text);
  if (!content) {
    throw new DraftGenerationError(
      "Respons LLM kosong (model gratis/reasoning mungkin menghabiskan token). Coba lagi atau ganti model di /admin/ai.",
    );
  }

  const contentText = markdownToPlainText(content);
  const words = contentText.split(/\s+/).filter(Boolean).length;
  const seoDescription = (candidate.summary?.trim() || contentText.slice(0, 160)).slice(0, 160);

  // Slug lookup does its own round trips — keep it outside the write phase.
  // Writes are sequential on purpose: DATABASE_URL is the transaction-mode
  // pooler (port 6543, pgbouncer=true), where interactive transactions fail
  // to start ("Unable to start a transaction in the given time"). The article
  // create is the atomic unit (nested sources); revision/candidate updates
  // follow, and a failure after the create removes the orphan article.
  const slug = await uniqueSlug(slugify(title));

  const article = await prisma.article.create({
    data: {
      slug,
      title,
      summary: seoDescription,
      content,
      contentText,
      status: "DRAFT",
      readMinutes: Math.max(1, Math.round(words / 200)),
      seoTitle: title.slice(0, 70),
      seoDescription,
      seoKeywords: candidate.topics.length
        ? candidate.topics.join(", ")
        : `${category.name.toLowerCase()}, ${candidate.categorySlug}`,
      originalTitle: candidate.originalTitle,
      originalUrl: candidate.url,
      originalPublishedAt: candidate.publishedAt,
      verificationStatus: effectiveVerification,
      trendingScore: candidate.trendingScore,
      aiAssisted: true,
      aiModel: result.model,
      candidateId: candidate.id,
      categoryId: category.id,
      authorId: input.authorId,
      sources: {
        create: candidate.sources.map((source) => ({
          outletName: source.outletName,
          title: source.title,
          url: source.url,
          publishedAt: source.publishedAt,
          excerpt: source.excerpt,
          isPrimary: source.isPrimary,
        })),
      },
    },
  });

  try {
    await prisma.articleRevision.create({
      data: {
        articleId: article.id,
        revisionNumber: 1,
        title: article.title,
        summary: article.summary,
        content,
        contentText,
        status: "DRAFT",
        savedById: input.authorId,
      },
    });
    await prisma.newsCandidate.update({
      where: { id: candidate.id },
      data: {
        status: "USED",
        ...(singleSourceException ? { verification: "SINGLE_SOURCE" as const } : {}),
      },
    });
  } catch (error) {
    await prisma.article.delete({ where: { id: article.id } }).catch(() => undefined);
    throw error;
  }

  return {
    articleId: article.id,
    slug: article.slug,
    title: article.title,
    model: result.model,
    totalTokens: result.usage.totalTokens,
    costUsd: result.costUsd,
    singleSourceException,
  };
}
