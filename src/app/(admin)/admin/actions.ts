"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/dal";
import { destroySession } from "@/lib/auth/session";
import { markdownToPlainText } from "@/lib/markdown/plain-text";
import { renderMarkdownPreview } from "@/lib/markdown/render";
import { refreshArticle } from "@/lib/revalidate";
import { enqueueSearchIndex } from "@/lib/search/indexing";

export async function logoutAction() {
  await destroySession();
  redirect("/admin/login");
}

const articleSchema = z.object({
  id: z.string().optional(),
  title: z.string().trim().min(3, "Judul minimal 3 karakter."),
  slug: z.string().trim().optional(),
  kicker: z.string().trim().optional(),
  summary: z.string().trim().min(10, "Ringkasan minimal 10 karakter."),
  content: z.string().default(""),
  categoryId: z.string().min(1, "Pilih kategori."),
  authorId: z.string().min(1, "Pilih penulis."),
  status: z.enum(["DRAFT", "IN_REVIEW", "PUBLISHED", "ARCHIVED"]),
  format: z.enum(["STANDARD", "PHOTO", "VIDEO", "INFOGRAPHIC", "COLUMN"]),
  readMinutes: z.coerce.number().int().min(1).max(120),
  publishedAt: z.string().trim().optional(),
  coverId: z.string().trim().optional(),
  seoTitle: z.string().trim().max(120).optional(),
  seoDescription: z.string().trim().max(300).optional(),
  seoKeywords: z.string().trim().optional(),
  canonicalUrl: z.string().trim().optional(),
  socialImageId: z.string().trim().optional(),
});

export interface ArticleFormState {
  error: string | null;
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90);
}

// Slugs are public URLs, so they must stay unique and stable. A collision gets
// a numeric suffix rather than a 500 at publish time.
async function uniqueSlug(base: string, excludeId?: string) {
  const root = slugify(base) || "artikel";
  let candidate = root;
  for (let n = 2; ; n += 1) {
    const clash = await prisma.article.findFirst({
      where: { slug: candidate, ...(excludeId ? { id: { not: excludeId } } : {}) },
      select: { id: true },
    });
    if (!clash) return candidate;
    candidate = `${root}-${n}`;
  }
}

export async function saveArticleAction(
  _previous: ArticleFormState,
  formData: FormData,
): Promise<ArticleFormState> {
  await requireRole("ADMIN", "WRITER", "REVIEWER");

  const parsed = articleSchema.safeParse({
    id: formData.get("id") || undefined,
    title: formData.get("title"),
    slug: formData.get("slug"),
    kicker: formData.get("kicker"),
    summary: formData.get("summary"),
    content: formData.get("content") ?? "",
    categoryId: formData.get("categoryId"),
    authorId: formData.get("authorId"),
    status: formData.get("status"),
    format: formData.get("format") ?? "STANDARD",
    readMinutes: formData.get("readMinutes") ?? 1,
    publishedAt: formData.get("publishedAt"),
    coverId: formData.get("coverId"),
    seoTitle: formData.get("seoTitle") ?? undefined,
    seoDescription: formData.get("seoDescription") ?? undefined,
    seoKeywords: formData.get("seoKeywords") ?? undefined,
    canonicalUrl: formData.get("canonicalUrl") ?? undefined,
    socialImageId: formData.get("socialImageId") ?? undefined,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data artikel tidak valid." };
  }

  const input = parsed.data;
  const topicIds = formData.getAll("topicIds").map(String).filter(Boolean);
  const contentText = markdownToPlainText(input.content);
  const noIndex = formData.get("noIndex") === "on";

  // Publishing stamps a date the first time; re-saving a published article must
  // not silently move it to the top of the homepage.
  let publishedAt: Date | null = input.publishedAt ? new Date(input.publishedAt) : null;
  if (!publishedAt && input.status === "PUBLISHED") publishedAt = new Date();

  const slug = await uniqueSlug(input.slug || input.title, input.id);

  const base = {
    title: input.title,
    slug,
    kicker: input.kicker || null,
    summary: input.summary,
    content: input.content,
    contentText,
    status: input.status,
    format: input.format,
    readMinutes: input.readMinutes,
    publishedAt,
    isBreaking: formData.get("isBreaking") === "on",
    isFeatured: formData.get("isFeatured") === "on",
    isLive: formData.get("isLive") === "on",
    seoTitle: input.seoTitle || null,
    seoDescription: input.seoDescription || null,
    seoKeywords: input.seoKeywords || null,
    canonicalUrl: input.canonicalUrl || null,
    noIndex,
  };

  // Relations are written with connect/set rather than scalar ids, because
  // topics and cover cannot be combined with unchecked scalar writes in one
  // Prisma input.
  let id = input.id;
  if (id) {
    const existing = await prisma.article.findUnique({ where: { id }, select: { slug: true } });
    if (!existing) return { error: "Artikel tidak ditemukan." };
    await prisma.article.update({
      where: { id },
      data: {
        ...base,
        category: { connect: { id: input.categoryId } },
        author: { connect: { id: input.authorId } },
        cover: input.coverId ? { connect: { id: input.coverId } } : { disconnect: true },
        socialImage: input.socialImageId
          ? { connect: { id: input.socialImageId } }
          : { disconnect: true },
        topics: { set: topicIds.map((topicId) => ({ id: topicId })) },
      },
    });
    refreshArticle({ id, slug: existing.slug });
    if (existing.slug !== slug) refreshArticle({ slug });
  } else {
    const created = await prisma.article.create({
      data: {
        ...base,
        category: { connect: { id: input.categoryId } },
        author: { connect: { id: input.authorId } },
        cover: input.coverId ? { connect: { id: input.coverId } } : undefined,
        socialImage: input.socialImageId ? { connect: { id: input.socialImageId } } : undefined,
        topics: { connect: topicIds.map((topicId) => ({ id: topicId })) },
      },
      select: { id: true },
    });
    id = created.id;
    refreshArticle({ id });
  }

  await enqueueSearchIndex("ARTICLE", id);
  redirect(`/admin/articles/${id}?saved=1`);
}

export async function deleteArticleAction(formData: FormData) {
  await requireRole("ADMIN");
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const article = await prisma.article.findUnique({ where: { id }, select: { slug: true } });
  if (!article) return;

  await prisma.article.delete({ where: { id } });
  refreshArticle({ id, slug: article.slug });
  await prisma.searchIndexJob.upsert({
    where: { documentType_documentId: { documentType: "ARTICLE", documentId: id } },
    create: {
      documentType: "ARTICLE",
      documentId: id,
      contentHash: "",
      status: "PENDING",
      nextAttemptAt: new Date(),
    },
    update: {
      contentHash: "",
      status: "PENDING",
      lastError: null,
      nextAttemptAt: new Date(),
    },
  });
  redirect("/admin/articles");
}

export async function previewArticleAction(content: string) {
  await requireRole("ADMIN", "WRITER", "REVIEWER");
  return renderMarkdownPreview(content);
}
