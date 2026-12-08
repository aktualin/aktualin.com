import { connection } from "next/server";

export const instant = false;

import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/dal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DeleteButton } from "../components/delete-button";
import { AdminHeader } from "../components/admin-shell";
import {
  DataTable,
  type DataTableColumn,
  type DataTableRow,
} from "../components/data-table";
import { deleteCategoryAction } from "./actions";

const ERRORS: Record<string, string> = {
  inuse: "Kategori masih dipakai artikel, jadi tidak bisa dihapus.",
  children: "Hapus atau pindahkan sub-kategorinya dulu.",
};

const COLUMNS: DataTableColumn[] = [
  { key: "name", header: "Nama", sortable: true },
  { key: "articles", header: "Artikel", sortable: true },
  { key: "order", header: "Urutan", sortable: true },
  { key: "status", header: "Status", sortable: true },
  { key: "actions", header: "Aksi", align: "right" },
];

export default async function AdminCategoriesPage({ searchParams }: PageProps<"/admin/categories">) {
  await connection();
  await requireRole("ADMIN");
  const { error } = await searchParams;
  const errorKey = Array.isArray(error) ? error[0] : error;

  const categories = await prisma.category.findMany({
    orderBy: [{ order: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      slug: true,
      order: true,
      isActive: true,
      parentId: true,
      _count: { select: { articles: true } },
    },
  });

  const top = categories.filter((c) => !c.parentId);
  const childrenOf = (id: string) => categories.filter((c) => c.parentId === id);
  const ordered = top.flatMap((parent) => [parent, ...childrenOf(parent.id)]);
  const namesById = new Map(categories.map((category) => [category.id, category.name]));

  const rows: DataTableRow[] = ordered.map((category) => {
    const parentName = category.parentId
      ? namesById.get(category.parentId) ?? ""
      : "";
    const statusLabel = category.isActive ? "Aktif" : "Nonaktif";
    return {
      id: category.id,
      searchText: [category.name, category.slug, parentName, statusLabel].join(" "),
      sortValues: {
        name: category.parentId ? `${parentName} ${category.name}` : category.name,
        articles: category._count.articles,
        order: category.order,
        status: statusLabel,
      },
      cells: {
        name: (
          <>
            <Link
              href={`/admin/categories/${category.id}`}
              className={`font-semibold hover:text-brand ${category.parentId ? "pl-6 text-ink-soft" : ""}`}
            >
              {category.parentId ? `— ${category.name}` : category.name}
            </Link>
            <div
              className={`font-mono text-xs text-ink-muted ${category.parentId ? "pl-6" : ""}`}
            >
              /{category.slug}
            </div>
          </>
        ),
        articles: (
          <span className="text-ink-soft">{category._count.articles}</span>
        ),
        order: <span className="text-ink-soft">{category.order}</span>,
        status: (
          <Badge variant={category.isActive ? "default" : "secondary"}>
            {statusLabel}
          </Badge>
        ),
        actions: (
          <DeleteButton
            action={deleteCategoryAction}
            id={category.id}
            title={`Hapus kategori "${category.name}"?`}
            description="Kategori yang masih dipakai artikel atau punya sub-kategori tidak akan dihapus."
          />
        ),
      },
    };
  });

  return (
    <div>
      <AdminHeader
        title="Kategori"
        description="Susunan menu dan rubrik. Satu tingkat sub-kategori."
        action={
          <Button asChild>
            <Link href="/admin/categories/new">Kategori baru</Link>
          </Button>
        }
      />

      {errorKey && ERRORS[errorKey] && (
        <p role="alert" className="mb-4 rounded-lg border border-brand/30 bg-brand/5 px-4 py-2 text-sm font-medium text-brand">
          {ERRORS[errorKey]}
        </p>
      )}

      <DataTable
        columns={COLUMNS}
        rows={rows}
        searchPlaceholder="Cari kategori…"
        emptyMessage="Tidak ada kategori yang cocok."
        initialSort={{ key: "order", direction: "asc" }}
      />
    </div>
  );
}
