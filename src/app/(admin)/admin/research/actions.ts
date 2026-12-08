"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/dal";
import { markdownToPlainText } from "@/lib/markdown/plain-text";
import { renderMarkdownPreview } from "@/lib/markdown/render";
import { slugify } from "@/lib/admin/slug";
import { refreshResearch } from "@/lib/revalidate";
import { enqueueSearchIndex } from "@/lib/search/indexing";

const schema = z.object({
  id: z.string().optional(),
  title: z.string().trim().min(3, "Judul minimal 3 karakter."),
  slug: z.string().trim().optional(),
  summary: z.string().trim().min(10, "Ringkasan minimal 10 karakter."),
  description: z.string().trim().optional(),
  content: z.string().default(""),
  categoryId: z.string().min(1, "Pilih kategori."),
  authorId: z.string().min(1, "Pilih penulis."),
  status: z.enum(["DRAFT", "IN_REVIEW", "PUBLISHED", "ARCHIVED"]),
  access: z.enum(["PUBLIC", "SUBSCRIBER", "PAID"]),
  price: z.coerce.number().int().min(0).max(100_000_000).default(0),
  coverId: z.string().trim().optional(),
});

export interface ResearchFormState {
  error: string | null;
}

async function uniqueSlug(base: string, excludeId?: string) {
  const root = slugify(base) || "riset";
  let candidate = root;
  for (let n = 2; ; n += 1) {
    const clash = await prisma.research.findFirst({
      where: { slug: candidate, ...(excludeId ? { id: { not: excludeId } } : {}) },
      select: { id: true },
    });
    if (!clash) return candidate;
    candidate = `${root}-${n}`;
  }
}

export async function saveResearchAction(
  formData: FormData,
): Promise<void> {
  await requireRole("ADMIN", "WRITER", "REVIEWER");

  const parsed = schema.safeParse({
    id: formData.get("id") || undefined,
    title: formData.get("title"),
    slug: formData.get("slug"),
    summary: formData.get("summary"),
    description: formData.get("description"),
    content: formData.get("content") ?? "",
    categoryId: formData.get("categoryId"),
    authorId: formData.get("authorId"),
    status: formData.get("status"),
    access: formData.get("access"),
    price: formData.get("price") ?? 0,
    coverId: formData.get("coverId") || undefined,
  });
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Data riset tidak valid.");
  }

  const input = parsed.data;
  const slug = await uniqueSlug(input.slug || input.title, input.id);
  const data = {
    title: input.title,
    slug,
    summary: input.summary,
    description: input.description || "",
    content: input.content,
    contentText: markdownToPlainText(input.content),
    status: input.status,
    access: input.access,
    price: input.access === "PAID" ? input.price : 0,
    publishedAt:
      input.status === "PUBLISHED"
        ? new Date()
        : null,
    isFeatured: formData.get("isFeatured") === "on",
    category: { connect: { id: input.categoryId } },
    author: { connect: { id: input.authorId } },
    cover: input.coverId ? { connect: { id: input.coverId } } : { disconnect: true },
  };

  let id = input.id;
  if (id) {
    const existing = await prisma.research.findUnique({
      where: { id },
      select: { publishedAt: true, slug: true },
    });
    if (!existing) throw new Error("Riset tidak ditemukan.");
    await prisma.research.update({
      where: { id },
      data: {
        ...data,
        publishedAt:
          input.status === "PUBLISHED"
            ? (existing.publishedAt ?? data.publishedAt)
            : null,
      },
    });
  } else {
    const created = await prisma.research.create({
      data,
      select: { id: true },
    });
    id = created.id;
  }

  refreshResearch({ id });
  await enqueueSearchIndex("RESEARCH", id);
  redirect(`/admin/research/${id}?saved=1`);
}

export async function deleteResearchAction(formData: FormData) {
  await requireRole("ADMIN");
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  await prisma.research.delete({ where: { id } }).catch(() => null);
  await prisma.searchIndexJob.upsert({
    where: { documentType_documentId: { documentType: "RESEARCH", documentId: id } },
    create: {
      documentType: "RESEARCH",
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
  refreshResearch({ id });
  redirect("/admin/research");
}

export async function previewResearchAction(content: string) {
  await requireRole("ADMIN", "WRITER", "REVIEWER");
  return renderMarkdownPreview(content);
}
