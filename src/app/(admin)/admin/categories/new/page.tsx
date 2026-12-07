import { connection } from "next/server";

export const instant = false;

import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/dal";
import { AdminHeader } from "../../components/admin-shell";
import { CategoryForm } from "../category-form";

export default async function NewCategoryPage() {
  await connection();
  await requireRole("ADMIN");

  const parents = await prisma.category.findMany({
    where: { parentId: null },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

  return (
    <div className="max-w-2xl">
      <AdminHeader title="Kategori baru" />
      <div className="rounded-xl border border-line bg-surface p-6">
        <CategoryForm
          values={{ name: "", slug: "", description: "", parentId: null, order: 0, isActive: true }}
          parents={parents}
        />
      </div>
    </div>
  );
}
