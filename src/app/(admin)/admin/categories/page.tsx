import { connection } from "next/server";

export const instant = false;

import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/dal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DeleteButton } from "../components/delete-button";
import { AdminHeader } from "../components/admin-shell";
import { deleteCategoryAction } from "./actions";

const ERRORS: Record<string, string> = {
  inuse: "Kategori masih dipakai artikel, jadi tidak bisa dihapus.",
  children: "Hapus atau pindahkan sub-kategorinya dulu.",
};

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

      <div className="overflow-hidden rounded-xl border border-line bg-surface">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nama</TableHead>
              <TableHead>Artikel</TableHead>
              <TableHead>Urutan</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {ordered.map((category) => (
              <TableRow key={category.id}>
                <TableCell>
                  <Link
                    href={`/admin/categories/${category.id}`}
                    className={`font-semibold hover:text-brand ${category.parentId ? "pl-6 text-ink-soft" : ""}`}
                  >
                    {category.parentId ? `— ${category.name}` : category.name}
                  </Link>
                  <div className={`font-mono text-xs text-ink-muted ${category.parentId ? "pl-6" : ""}`}>
                    /{category.slug}
                  </div>
                </TableCell>
                <TableCell className="text-ink-soft">{category._count.articles}</TableCell>
                <TableCell className="text-ink-soft">{category.order}</TableCell>
                <TableCell>
                  <Badge variant={category.isActive ? "default" : "secondary"}>
                    {category.isActive ? "Aktif" : "Nonaktif"}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  <DeleteButton
                    action={deleteCategoryAction}
                    id={category.id}
                    title={`Hapus kategori "${category.name}"?`}
                    description="Kategori yang masih dipakai artikel atau punya sub-kategori tidak akan dihapus."
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
