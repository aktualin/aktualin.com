import { connection } from "next/server";

export const instant = false;

import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/dal";
import { AdminHeader } from "../../components/admin-shell";
import { CategoryForm } from "../category-form";

export default async function EditCategoryPage({ params }: PageProps<"/admin/categories/[id]">) {
  await connection();
  await requireRole("ADMIN");
  const { id } = await params;

  const [category, parents] = await Promise.all([
    prisma.category.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        parentId: true,
        order: true,
        isActive: true,
      },
    }),
    prisma.category.findMany({
      where: { parentId: null },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  if (!category) notFound();

  return (
    <div className="max-w-2xl">
      <AdminHeader title="Ubah kategori" description={`/${category.slug}`} />
      <div className="rounded-xl border border-line bg-surface p-6">
        <CategoryForm
          values={{
            id: category.id,
            name: category.name,
            slug: category.slug,
            description: category.description ?? "",
            parentId: category.parentId,
            order: category.order,
            isActive: category.isActive,
          }}
          parents={parents}
        />
      </div>
    </div>
  );
}
