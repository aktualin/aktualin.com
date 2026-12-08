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
import { deleteTopicAction } from "./actions";

const COLUMNS: DataTableColumn[] = [
  { key: "name", header: "Nama", sortable: true },
  { key: "articles", header: "Artikel", sortable: true },
  { key: "order", header: "Urutan", sortable: true },
  { key: "featured", header: "Beranda", sortable: true },
  { key: "actions", header: "Aksi", align: "right" },
];

export default async function AdminTopicsPage() {
  await connection();
  await requireRole("ADMIN");

  const topics = await prisma.topic.findMany({
    orderBy: [{ order: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      slug: true,
      order: true,
      isFeatured: true,
      accentColor: true,
      _count: { select: { articles: true } },
    },
  });

  const rows: DataTableRow[] = topics.map((topic) => {
    const featuredLabel = topic.isFeatured ? "Tampil" : "Tidak tampil";
    return {
      id: topic.id,
      searchText: [topic.name, topic.slug, featuredLabel].join(" "),
      sortValues: {
        name: topic.name,
        articles: topic._count.articles,
        order: topic.order,
        featured: topic.isFeatured ? 1 : 0,
      },
      cells: {
        name: (
          <>
            <div className="flex items-center gap-2">
              <span
                className="size-3 shrink-0 rounded-full border border-line"
                style={{ backgroundColor: topic.accentColor }}
                aria-hidden
              />
              <Link
                href={`/admin/topics/${topic.id}`}
                className="font-semibold hover:text-brand"
              >
                {topic.name}
              </Link>
            </div>
            <div className="font-mono text-xs text-ink-muted">
              /topik/{topic.slug}
            </div>
          </>
        ),
        articles: <span className="text-ink-soft">{topic._count.articles}</span>,
        order: <span className="text-ink-soft">{topic.order}</span>,
        featured: topic.isFeatured ? (
          <Badge>Tampil</Badge>
        ) : (
          <span className="text-ink-muted">—</span>
        ),
        actions: (
          <DeleteButton
            action={deleteTopicAction}
            id={topic.id}
            title={`Hapus topik "${topic.name}"?`}
            description="Artikel yang menandai topik ini tidak terhapus, hanya kaitannya."
          />
        ),
      },
    };
  });

  return (
    <div>
      <AdminHeader
        title="Topik"
        description="Koleksi lintas-kategori dengan halaman sendiri."
        action={
          <Button asChild>
            <Link href="/admin/topics/new">Topik baru</Link>
          </Button>
        }
      />

      <DataTable
        columns={COLUMNS}
        rows={rows}
        searchPlaceholder="Cari topik…"
        emptyMessage="Tidak ada topik yang cocok."
        initialSort={{ key: "order", direction: "asc" }}
      />
    </div>
  );
}
