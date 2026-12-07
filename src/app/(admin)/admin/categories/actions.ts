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
  description: z.string().trim().optional(),
  parentId: z.string().trim().optional(),
  order: z.coerce.number().int().min(0).max(999).default(0),
});

export interface CategoryFormState {
  error: string | null;
}

async function uniqueSlug(base: string, excludeId?: string) {
  const root = slugify(base) || "kategori";
  let candidate = root;
  for (let n = 2; ; n += 1) {
    const clash = await prisma.category.findFirst({
      where: { slug: candidate, ...(excludeId ? { id: { not: excludeId } } : {}) },
      select: { id: true },
    });
    if (!clash) return candidate;
    candidate = `${root}-${n}`;
  }
}

export async function saveCategoryAction(
  _previous: CategoryFormState,
  formData: FormData,
): Promise<CategoryFormState> {
  await requireRole("ADMIN");

  const parsed = schema.safeParse({
    id: formData.get("id") || undefined,
    name: formData.get("name"),
    slug: formData.get("slug"),
    description: formData.get("description"),
    parentId: formData.get("parentId"),
    order: formData.get("order") ?? 0,
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data tidak valid." };
  }

  const input = parsed.data;
  // Only one level of nesting: a category cannot be its own parent, and a parent
  // must itself be top-level.
  let parentId: string | null = input.parentId || null;
  if (parentId) {
    if (parentId === input.id) return { error: "Kategori tidak bisa menjadi induknya sendiri." };
    const parent = await prisma.category.findUnique({
      where: { id: parentId },
      select: { parentId: true },
    });
    if (!parent) return { error: "Induk tidak ditemukan." };
    if (parent.parentId) return { error: "Induk tidak boleh berupa sub-kategori." };
  }

  const slug = await uniqueSlug(input.slug || input.name, input.id);
  const data = {
    name: input.name,
    slug,
    description: input.description || null,
    order: input.order,
    parentId,
    isActive: formData.get("isActive") === "on",
  };

  if (input.id) {
    await prisma.category.update({ where: { id: input.id }, data });
  } else {
    await prisma.category.create({ data });
  }

  refreshTaxonomy();
  redirect("/admin/categories?saved=1");
}

export async function deleteCategoryAction(formData: FormData) {
  await requireRole("ADMIN");
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const used = await prisma.article.count({ where: { categoryId: id } });
  if (used > 0) redirect("/admin/categories?error=inuse");

  const children = await prisma.category.count({ where: { parentId: id } });
  if (children > 0) redirect("/admin/categories?error=children");

  await prisma.category.delete({ where: { id } }).catch(() => null);
  refreshTaxonomy();
  redirect("/admin/categories");
}
