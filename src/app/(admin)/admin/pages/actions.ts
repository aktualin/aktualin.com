"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/dal";
import { markdownToPlainText } from "@/lib/markdown/plain-text";
import { renderMarkdownPreview } from "@/lib/markdown/render";
import { refreshPage } from "@/lib/revalidate";

const pageSchema = z.object({
  id: z.string().optional(),
  title: z.string().trim().min(3, "Judul minimal 3 karakter."),
  slug: z.string().trim().optional(),
  summary: z.string().trim().max(400, "Ringkasan maksimal 400 karakter.").optional(),
  content: z.string().default(""),
  status: z.enum(["DRAFT", "PUBLISHED"]),
});

export interface PageFormState {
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

async function uniqueSlug(base: string, excludeId?: string) {
  const root = slugify(base) || "halaman";
  let candidate = root;
  for (let n = 2; ; n += 1) {
    const clash = await prisma.page.findFirst({
      where: { slug: candidate, ...(excludeId ? { id: { not: excludeId } } : {}) },
      select: { id: true },
    });
    if (!clash) return candidate;
    candidate = `${root}-${n}`;
  }
}

export async function savePageAction(
  _previous: PageFormState,
  formData: FormData,
): Promise<PageFormState> {
  await requireRole("ADMIN", "WRITER", "REVIEWER");

  const parsed = pageSchema.safeParse({
    id: formData.get("id") || undefined,
    title: formData.get("title"),
    slug: formData.get("slug"),
    summary: formData.get("summary"),
    content: formData.get("content") ?? "",
    status: formData.get("status"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data halaman tidak valid." };
  }

  const input = parsed.data;
  const contentText = markdownToPlainText(input.content);

  let publishedAt: Date | null = null;
  if (input.status === "PUBLISHED") publishedAt = new Date();

  const slug = await uniqueSlug(input.slug || input.title, input.id);

  const base = {
    title: input.title,
    slug,
    summary: input.summary || null,
    content: input.content,
    contentText,
    status: input.status,
    publishedAt,
  };

  let id = input.id;
  if (id) {
    const existing = await prisma.page.findUnique({
      where: { id },
      select: { slug: true, publishedAt: true },
    });
    if (!existing) return { error: "Halaman tidak ditemukan." };

    // Re-saving a published page keeps its original publication date.
    await prisma.page.update({
      where: { id },
      data: {
        ...base,
        publishedAt:
          input.status === "PUBLISHED"
            ? (existing.publishedAt ?? publishedAt)
            : null,
      },
    });
    refreshPage({ id, slug: existing.slug });
    if (existing.slug !== slug) refreshPage({ slug });
  } else {
    const created = await prisma.page.create({
      data: base,
      select: { id: true },
    });
    id = created.id;
    refreshPage({ id, slug });
  }

  redirect(`/admin/pages/${id}?saved=1`);
}

export async function deletePageAction(formData: FormData) {
  await requireRole("ADMIN");
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const page = await prisma.page.findUnique({ where: { id }, select: { slug: true } });
  if (!page) return;

  await prisma.page.delete({ where: { id } });
  refreshPage({ id, slug: page.slug });
  redirect("/admin/pages");
}

export async function previewPageAction(content: string) {
  await requireRole("ADMIN", "WRITER", "REVIEWER");
  return renderMarkdownPreview(content);
}
