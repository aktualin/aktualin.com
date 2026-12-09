import "server-only";
import { prisma } from "@/lib/prisma";
import { slugify } from "@/lib/admin/slug";
import { markdownToPlainText } from "@/lib/markdown/plain-text";
import { evaluatePublishGate } from "@/lib/publish";
import { invalidateArticle, invalidateMedia } from "@/lib/revalidate";
import { enqueueSearchIndex } from "@/lib/search/indexing";
import { contentHash, putObject, buildStorageKey } from "@/lib/storage";
import { normalizeTitle, fingerprintTitle } from "@/lib/news/dedupe";
import { hostName } from "./extract";
import type { ExtractedArticle } from "./extract";
import { buildExcerptMarkdown, buildFullMarkdown } from "./extract";

export interface ImportOptions {
  categorySlug: string;
  allowFullText: boolean;
  authorId: string;
  dryRun?: boolean;
  cronRunId?: string | null;
}

export interface ImportResult {
  ok: boolean;
  skipped?: boolean;
  reason?: string;
  articleId?: string;
  slug?: string;
  title?: string;
}

async function uniqueSlug(base: string): Promise<string> {
  const root = slugify(base).slice(0, 80) || "berita";
  let candidate = root;
  for (let n = 2; n < 200; n += 1) {
    const clash = await prisma.article.findFirst({ where: { slug: candidate }, select: { id: true } });
    if (!clash) return candidate;
    candidate = `${root}-${n}`;
  }
  return `${root}-${Date.now()}`;
}

async function findDuplicate(extracted: ExtractedArticle): Promise<string | null> {
  const byUrl = await prisma.article.findFirst({
    where: { originalUrl: extracted.url },
    select: { id: true },
  });
  if (byUrl) return "URL sudah pernah diimpor";
  // title fingerprint guard (recent)
  const fp = fingerprintTitle(extracted.title);
  if (fp) {
    const recent = await prisma.article.findFirst({
      where: {
        createdAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
        title: { equals: extracted.title, mode: "insensitive" },
      },
      select: { id: true },
    });
    if (recent) return "Judul sama sudah ada";
    // loose: same normalized title
    const norm = normalizeTitle(extracted.title);
    if (norm.length > 20) {
      const rows = await prisma.article.findMany({
        where: { createdAt: { gte: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000) } },
        select: { title: true },
        take: 300,
        orderBy: { createdAt: "desc" },
      });
      if (rows.some((r) => normalizeTitle(r.title) === norm)) return "Judul mirip sudah ada";
    }
  }
  return null;
}

async function downloadAndStoreCover(imageUrl: string, title: string): Promise<{ id: string } | null> {
  try {
    const res = await fetch(imageUrl, {
      headers: { "user-agent": "AktualinBot/1.0 (+https://www.aktualin.com)" },
      signal: AbortSignal.timeout(15000),
      redirect: "follow",
    });
    if (!res.ok) return null;
    const ct = (res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (!ct.startsWith("image/")) return null;
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.byteLength < 2000 || bytes.byteLength > 8 * 1024 * 1024) return null;
    const ext = ct.includes("png") ? "png" : ct.includes("webp") ? "webp" : ct.includes("gif") ? "gif" : "jpg";
    const hash = contentHash(bytes);
    const base = slugify(title).slice(0, 50) || "cover";
    const storageKey = buildStorageKey({ kind: "image", basename: base, hash, ext });
    const url = await putObject({ key: storageKey, body: bytes, contentType: ct });
    let handle = base;
    for (let n = 2; n < 200; n += 1) {
      const clash = await prisma.mediaAsset.findUnique({ where: { handle }, select: { id: true } });
      if (!clash) break;
      handle = `${base}-${n}`;
    }
    const asset = await prisma.mediaAsset.create({
      data: {
        kind: "IMAGE",
        url,
        storageKey,
        mimeType: ct,
        byteSize: bytes.byteLength,
        alt: title.slice(0, 180),
        caption: title.slice(0, 180),
        credit: hostName(imageUrl),
        handle,
      },
      select: { id: true },
    });
    return asset;
  } catch {
    return null;
  }
}

export async function importExtractedArticle(
  extracted: ExtractedArticle,
  opts: ImportOptions,
): Promise<ImportResult> {
  const title = extracted.title.replace(/\s+/g, " ").trim().slice(0, 180);
  if (title.length < 10) return { ok: false, skipped: true, reason: "Judul terlalu pendek" };

  const dup = await findDuplicate(extracted);
  if (dup) return { ok: false, skipped: true, reason: dup };

  const category = await prisma.category.findUnique({
    where: { slug: opts.categorySlug },
    select: { id: true, name: true },
  });
  if (!category) return { ok: false, reason: `Kategori '${opts.categorySlug}' tidak ditemukan` };

  const markdown = opts.allowFullText ? buildFullMarkdown(extracted) : buildExcerptMarkdown(extracted);
  const contentText = markdownToPlainText(markdown);
  if (contentText.length < 300) {
    return { ok: false, skipped: true, reason: `Konten terlalu pendek (${contentText.length} char)` };
  }

  const slug = await uniqueSlug(title);
  const excerpt = (extracted.excerpt || contentText).slice(0, 280);
  const now = new Date();
  const publishedAt = extracted.publishedAt && extracted.publishedAt <= now ? extracted.publishedAt : now;
  const outlet = extracted.siteName || hostName(extracted.url);

  if (opts.dryRun) {
    return { ok: true, slug, title, reason: "dry-run" };
  }

  const cover = extracted.imageUrl ? await downloadAndStoreCover(extracted.imageUrl, title) : null;

  const article = await prisma.article.create({
    data: {
      slug,
      title,
      summary: excerpt,
      content: markdown,
      contentText,
      status: "PUBLISHED",
      format: "STANDARD",
      isBreaking: false,
      isFeatured: false,
      isLive: false,
      readMinutes: Math.max(1, Math.round(contentText.split(/\s+/).filter(Boolean).length / 200)),
      publishedAt: now, // tayang sekarang
      seoTitle: title.slice(0, 70),
      seoDescription: excerpt.slice(0, 160),
      seoKeywords: `${category.name.toLowerCase()}, ${opts.categorySlug}, viral`,
      canonicalUrl: extracted.url,
      noIndex: false,
      originalTitle: title,
      originalUrl: extracted.url,
      originalPublishedAt: publishedAt,
      verificationStatus: "SINGLE_SOURCE",
      aiAssisted: false,
      categoryId: category.id,
      authorId: opts.authorId,
      coverId: cover?.id ?? undefined,
      socialImageId: cover?.id ?? undefined,
      sources: {
        create: [{
          outletName: outlet,
          title,
          url: extracted.url,
          publishedAt,
          excerpt: excerpt.slice(0, 300),
          isPrimary: true,
        }],
      },
    },
    select: { id: true, slug: true, title: true },
  });

  await prisma.articleRevision.create({
    data: {
      articleId: article.id,
      revisionNumber: 1,
      title: article.title,
      summary: excerpt,
      content: markdown,
      contentText,
      status: "PUBLISHED",
      publishedAt: now,
      savedById: opts.authorId,
      metadata: { source: "daily-scrape", originalUrl: extracted.url, cronRunId: opts.cronRunId ?? null },
    },
  });

  await prisma.articlePublishLog.create({
    data: {
      articleId: article.id,
      outcome: "PUBLISHED",
      cronRunId: opts.cronRunId ?? null,
      errorMessage: "auto-scrape (tanpa review, kutipan+link sumber)",
    },
  });

  // Invalidate caches + search index (best-effort).
  try { invalidateArticle({ id: article.id, slug: article.slug }); } catch {}
  if (cover) { try { invalidateMedia(); } catch {} }
  try { await enqueueSearchIndex("ARTICLE", article.id); } catch (e) { console.error("[scrape] index enqueue failed", e); }

  return { ok: true, articleId: article.id, slug: article.slug, title: article.title };
}
