"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/dal";
import { slugify } from "@/lib/admin/slug";
import { refreshTaxonomy } from "@/lib/revalidate";

const schema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2, "Nama minimal 2 karakter."),
  slug: z.string().trim().optional(),
  tagline: z.string().trim().optional(),
  description: z.string().trim().optional(),
  heroImageId: z.string().trim().optional(),
  accentColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, "Warna harus format #rrggbb.")
    .default("#0f172a"),
  order: z.coerce.number().int().min(0).max(999).default(0),
});

export interface TopicFormState {
  error: string | null;
}

async function uniqueSlug(base: string, excludeId?: string) {
  const root = slugify(base) || "topik";
  let candidate = root;
  for (let n = 2; ; n += 1) {
    const clash = await prisma.topic.findFirst({
      where: { slug: candidate, ...(excludeId ? { id: { not: excludeId } } : {}) },
      select: { id: true },
    });
    if (!clash) return candidate;
    candidate = `${root}-${n}`;
  }
}

export async function saveTopicAction(
  _previous: TopicFormState,
  formData: FormData,
): Promise<TopicFormState> {
  await requireRole("ADMIN");

  const parsed = schema.safeParse({
    id: formData.get("id") || undefined,
    name: formData.get("name"),
    slug: formData.get("slug"),
    tagline: formData.get("tagline"),
    description: formData.get("description"),
    heroImageId: formData.get("heroImageId"),
    accentColor: formData.get("accentColor") || "#0f172a",
    order: formData.get("order") ?? 0,
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data tidak valid." };
  }

  const input = parsed.data;
  const slug = await uniqueSlug(input.slug || input.name, input.id);
  const data = {
    name: input.name,
    slug,
    tagline: input.tagline || null,
    description: input.description || null,
    accentColor: input.accentColor,
    order: input.order,
    isFeatured: formData.get("isFeatured") === "on",
    heroImage: input.heroImageId
      ? { connect: { id: input.heroImageId } }
      : input.id
        ? { disconnect: true }
        : undefined,
  };

  if (input.id) {
    await prisma.topic.update({ where: { id: input.id }, data });
  } else {
    await prisma.topic.create({ data });
  }

  refreshTaxonomy();
  redirect("/admin/topics?saved=1");
}

export async function deleteTopicAction(formData: FormData) {
  await requireRole("ADMIN");
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  // Topics are a soft tag on articles (many-to-many), so deleting one only drops
  // the associations, never an article.
  await prisma.topic.delete({ where: { id } }).catch(() => null);
  refreshTaxonomy();
  redirect("/admin/topics");
}
