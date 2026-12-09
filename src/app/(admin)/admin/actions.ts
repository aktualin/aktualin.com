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
import { Prisma } from "@/generated/prisma/client";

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
  contentJson: z.string().optional(),
  contentHtml: z.string().optional(),
  contentText: z.string().optional(),
  categoryId: z.string().min(1, "Pilih kategori."),
  authorId: z.string().min(1, "Pilih penulis."),
  status: z.enum(["DRAFT", "IN_REVIEW", "SCHEDULED", "PUBLISHED", "ARCHIVED"]),
  format: z.enum(["STANDARD", "PHOTO", "VIDEO", "INFOGRAPHIC", "COLUMN"]),
  readMinutes: z.coerce.number().int().min(1).max(120),
  publishedAt: z.string().trim().optional(),
  scheduledAt: z.string().trim().optional(),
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

function parseEditorialDate(value: string | undefined): Date | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value);
  if (!match) return null;
  const [, year, month, day, hour, minute, second = "0"] = match;
  // datetime-local is intentionally editorial WIB (UTC+7), not browser/server timezone.
  return new Date(
    Date.UTC(
      Number(year),
      Number(month) - 1,
      Number(day),
      Number(hour) - 7,
      Number(minute),
      Number(second),
    ),
  );
}

function tiptapJsonToMarkdown(json: Prisma.InputJsonValue | undefined): string {
  if (!json || typeof json !== "object" || Array.isArray(json)) return "";
  const node = json as Record<string, unknown>;

  const inlineText = (value: unknown): string => {
    if (!value || typeof value !== "object") return "";
    const record = value as Record<string, unknown>;
    if (record.type === "text" && typeof record.text === "string") {
      let text = record.text;
      const marks = Array.isArray(record.marks) ? record.marks as Record<string, unknown>[] : [];
      if (marks.some((mark) => mark.type === "bold")) text = `**${text}**`;
      if (marks.some((mark) => mark.type === "italic")) text = `_${text}_`;
      if (marks.some((mark) => mark.type === "underline")) text = `<u>${text}</u>`;
      if (marks.some((mark) => mark.type === "strike")) text = `~~${text}~~`;
      if (marks.some((mark) => mark.type === "code")) text = `\`${text}\``;
      const link = marks.find((mark) => mark.type === "link");
      if (link && typeof link.attrs === "object") {
        const href = (link.attrs as Record<string, unknown>).href;
        if (typeof href === "string") text = `[${text}](${href})`;
      }
      return text;
    }
    if (record.type === "hardBreak") return "\n";
    if (record.type === "image" && typeof record.attrs === "object") {
      const attrs = record.attrs as Record<string, unknown>;
      const src = typeof attrs.src === "string" ? attrs.src : "";
      const alt = typeof attrs.alt === "string" ? attrs.alt : "";
      return src ? `![${alt}](${src})` : "";
    }
    if (record.type === "embed" && typeof record.attrs === "object") {
      const attrs = record.attrs as Record<string, unknown>;
      if (attrs.provider === "youtube" && typeof attrs.url === "string") {
        try {
          const url = new URL(attrs.url);
          const id = url.searchParams.get("v") || url.pathname.split("/").filter(Boolean).pop();
          return id ? `\n\n::youtube{id="${id}" title=""}\n\n` : "";
        } catch {
          return "";
        }
      }
      return "";
    }
    const children = Array.from(Array.isArray(record.content) ? record.content : []);
    return children.map(inlineText).join("");
  };

  const blockText = (value: unknown, ordered = false, index = 0): string => {
    if (!value || typeof value !== "object") return "";
    const record = value as Record<string, unknown>;
    const children = Array.isArray(record.content) ? record.content : [];
    const childText = () => children.map((child) => inlineText(child)).join("");
    if (record.type === "heading") {
      const attrs = typeof record.attrs === "object" ? record.attrs as Record<string, unknown> : {};
      const level = typeof attrs.level === "number" ? attrs.level : 2;
      return `${"#".repeat(Math.max(1, Math.min(6, level)))} ${childText()}\n\n`;
    }
    if (record.type === "paragraph") return `${childText()}\n\n`;
    if (record.type === "blockquote") return children.map((child) => `> ${blockText(child).trim()}\n`).join("") + "\n";
    if (record.type === "bulletList") return children.map((child) => `- ${blockText(child).trim()}\n`).join("") + "\n";
    if (record.type === "orderedList") return children.map((child, childIndex) => `${childIndex + 1}. ${blockText(child).trim()}\n`).join("") + "\n";
    if (record.type === "listItem") return children.map((child) => blockText(child).trim()).join("\n");
    if (record.type === "codeBlock") return `\`\`\`\n${childText()}\n\`\`\`\n\n`;
    if (record.type === "horizontalRule") return "---\n\n";
    if (record.type === "table") return children.map((row) => blockText(row)).join("") + "\n";
    if (record.type === "tableRow") {
      const cells = children.map((cell) => blockText(cell).replace(/\n/g, " ").trim());
      return `| ${cells.join(" | ")} |\n`;
    }
    if (record.type === "tableHeader" || record.type === "tableCell") return childText();
    if (record.type === "sandboxEmbed") {
      const attrs =
        typeof record.attrs === "object" && record.attrs
          ? (record.attrs as Record<string, unknown>)
          : {};
      const lang =
        attrs.lang === "js" || attrs.lang === "css" ? attrs.lang : "html";
      const code =
        typeof attrs.code === "string" ? attrs.code.replace(/\r\n?/g, "\n") : "";
      const longestFence = Math.max(
        0,
        ...Array.from(code.matchAll(/`+/g), (match) => match[0].length),
      );
      const fence = "`".repeat(Math.max(3, longestFence + 1));
      const height = Number(attrs.height);
      const meta =
        Number.isFinite(height) && height !== 360
          ? ` height=${Math.round(Math.min(2000, Math.max(120, height)))}`
          : "";
      return `\n\n${fence}embed-${lang}${meta}\n${code}\n${fence}\n\n`;
    }
    if (record.type === "embed" || record.type === "image") return `${inlineText(record)}\n\n`;
    return children.map((child, childIndex) => blockText(child, ordered, childIndex)).join("");
  };

  const content = Array.isArray(node.content) ? node.content : [];
  return content.map((child) => blockText(child)).join("").trim();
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
  const user = await requireRole("ADMIN", "WRITER", "REVIEWER");

  const parsed = articleSchema.safeParse({
    id: formData.get("id") || undefined,
    title: formData.get("title"),
    slug: formData.get("slug"),
    kicker: formData.get("kicker"),
    summary: formData.get("summary"),
    content: formData.get("content") ?? "",
    contentJson: formData.get("contentJson") ? String(formData.get("contentJson")) : undefined,
    contentHtml: formData.get("contentHtml") ? String(formData.get("contentHtml")) : undefined,
    contentText: formData.get("contentText") ? String(formData.get("contentText")) : undefined,
    categoryId: formData.get("categoryId"),
    authorId: formData.get("authorId"),
    status: formData.get("status"),
    format: formData.get("format") ?? "STANDARD",
    readMinutes: formData.get("readMinutes") ?? 1,
    publishedAt: formData.get("publishedAt"),
    scheduledAt: formData.get("scheduledAt"),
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
  let contentJson: Prisma.InputJsonValue | typeof Prisma.DbNull | undefined = undefined;
  if (input.contentJson) {
    try {
      const parsedJson = JSON.parse(input.contentJson);
      if (parsedJson && typeof parsedJson === "object") {
        contentJson = parsedJson as Prisma.InputJsonValue;
      }
    } catch {
      return { error: "Format isi artikel tidak valid." };
    }
  }
  const contentHtml = input.contentHtml?.trim() || null;
  const compatibilityContent = tiptapJsonToMarkdown(contentJson) || input.content;
  const contentText = input.contentText?.trim() || markdownToPlainText(compatibilityContent);
  const noIndex = formData.get("noIndex") === "on";

  // Publishing stamps a date the first time; re-saving a published article must
  // not silently move it to the top of the homepage.
  let publishedAt: Date | null = parseEditorialDate(input.publishedAt);
  if (!publishedAt && input.status === "PUBLISHED") publishedAt = new Date();
  let scheduledAt: Date | null = parseEditorialDate(input.scheduledAt);
  if (input.status === "SCHEDULED" && !scheduledAt) {
    return { error: "Tanggal publikasi terjadwal wajib diisi." };
  }
  if (input.status !== "SCHEDULED") scheduledAt = null;

  const slug = await uniqueSlug(input.slug || input.title, input.id);

  const base = {
    title: input.title,
    slug,
    kicker: input.kicker || null,
    summary: input.summary,
    content: compatibilityContent,
    contentJson,
    contentHtml,
    contentText,
    status: input.status,
    format: input.format,
    readMinutes: input.readMinutes,
    publishedAt,
    scheduledAt,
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
    const existing = await prisma.article.findUnique({
      where: { id },
      select: { slug: true, status: true, publishedAt: true, scheduledAt: true },
    });
    if (!existing) return { error: "Artikel tidak ditemukan." };
    if (existing.status === "PUBLISHED" && input.status === "PUBLISHED") {
      publishedAt = existing.publishedAt;
    }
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
    const revisionCount = await prisma.articleRevision.count({ where: { articleId: id } });
    await prisma.articleRevision.create({
      data: {
        articleId: id,
        revisionNumber: revisionCount + 1,
        title: input.title,
        kicker: input.kicker || null,
        summary: input.summary,
        content: compatibilityContent,
        contentJson,
        contentHtml,
        contentText,
        status: input.status,
        scheduledAt,
        publishedAt,
        savedById: user.id,
        metadata: {
          categoryId: input.categoryId,
          authorId: input.authorId,
          topicIds,
          coverId: input.coverId || null,
          socialImageId: input.socialImageId || null,
        },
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
    await prisma.articleRevision.create({
      data: {
        articleId: id,
        revisionNumber: 1,
        title: input.title,
        kicker: input.kicker || null,
        summary: input.summary,
        content: compatibilityContent,
        contentJson,
        contentHtml,
        contentText,
        status: input.status,
        scheduledAt,
        publishedAt,
        savedById: user.id,
        metadata: {
          categoryId: input.categoryId,
          authorId: input.authorId,
          topicIds,
          coverId: input.coverId || null,
          socialImageId: input.socialImageId || null,
        },
      },
    });
    refreshArticle({ id });
  }

  await enqueueSearchIndex("ARTICLE", id);
  redirect(`/admin/articles/${id}?saved=1`);
}

export async function deleteArticleAction(formData: FormData) {
  await requireRole("ADMIN");
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const article = await prisma.article.findUnique({
    where: { id },
    select: { slug: true, status: true },
  });
  if (!article) return;
  if (article.status === "PUBLISHED") return;

  await prisma.article.update({
    where: { id },
    data: { deletedAt: new Date(), status: "ARCHIVED" },
  });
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

export async function publishArticleAction(formData: FormData) {
  await requireRole("ADMIN", "REVIEWER");
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  const article = await prisma.article.findUnique({
    where: { id },
    select: { deletedAt: true },
  });
  if (!article || article.deletedAt) return;
  await prisma.article.update({
    where: { id },
    data: { status: "PUBLISHED", publishedAt: new Date(), scheduledAt: null },
  });
  refreshArticle({ id });
  await enqueueSearchIndex("ARTICLE", id);
  redirect(`/admin/articles/${id}?saved=1`);
}

export async function unpublishArticleAction(formData: FormData) {
  await requireRole("ADMIN", "REVIEWER");
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  const article = await prisma.article.findUnique({ where: { id }, select: { slug: true } });
  if (!article) return;
  await prisma.article.update({
    where: { id },
    data: { status: "DRAFT", publishedAt: null, scheduledAt: null },
  });
  refreshArticle({ id, slug: article.slug });
  await enqueueSearchIndex("ARTICLE", id);
  redirect(`/admin/articles/${id}?saved=1`);
}

export async function archiveArticleAction(formData: FormData) {
  await requireRole("ADMIN", "REVIEWER");
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  await prisma.article.update({
    where: { id },
    data: { status: "ARCHIVED", scheduledAt: null },
  });
  refreshArticle({ id });
  await enqueueSearchIndex("ARTICLE", id);
  redirect(`/admin/articles/${id}?saved=1`);
}

export async function cancelScheduleAction(formData: FormData) {
  await requireRole("ADMIN", "REVIEWER");
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  await prisma.article.update({
    where: { id },
    data: { status: "DRAFT", scheduledAt: null, publishedAt: null },
  });
  redirect(`/admin/articles/${id}?saved=1`);
}

export async function restoreArticleRevisionAction(formData: FormData) {
  await requireRole("ADMIN", "WRITER", "REVIEWER");
  const articleId = String(formData.get("articleId") ?? "");
  const revisionId = String(formData.get("revisionId") ?? "");
  if (!articleId || !revisionId) return;
  const revision = await prisma.articleRevision.findFirst({
    where: { id: revisionId, articleId },
  });
  if (!revision) return;
  await prisma.article.update({
    where: { id: articleId },
    data: {
      title: revision.title,
      kicker: revision.kicker,
      summary: revision.summary,
      content: revision.content,
      contentJson: revision.contentJson
        ? (revision.contentJson as Prisma.InputJsonValue)
        : undefined,
      contentHtml: revision.contentHtml,
      contentText: revision.contentText,
      status: "DRAFT",
      scheduledAt: null,
    },
  });
  await enqueueSearchIndex("ARTICLE", articleId);
  redirect(`/admin/articles/${articleId}?saved=1`);
}
