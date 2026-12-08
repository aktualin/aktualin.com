import { connection } from "next/server";

// Sibling navigations between admin pages are validated individually, so each
// page opts out of instant navigation on its own.
export const instant = false;

import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/dal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import type { PageStatus } from "@/generated/prisma/enums";
import { AdminHeader } from "../components/admin-shell";
import {
  DataTable,
  type DataTableColumn,
  type DataTableRow,
} from "../components/data-table";

const STATUS_LABEL: Record<PageStatus, string> = {
  DRAFT: "Draf",
  PUBLISHED: "Terbit",
};

const COLUMNS: DataTableColumn[] = [
  { key: "title", header: "Judul", sortable: true },
  { key: "status", header: "Status", sortable: true },
  { key: "updated", header: "Diperbarui", sortable: true },
];

export default async function AdminPagesPage() {
  await connection();
  await requireRole("ADMIN", "WRITER", "REVIEWER");

  const pages = await prisma.page.findMany({
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      slug: true,
      title: true,
      status: true,
      updatedAt: true,
    },
  });

  const rows: DataTableRow[] = pages.map((page) => ({
    id: page.id,
    searchText: [page.title, page.slug, STATUS_LABEL[page.status]].join(" "),
    sortValues: {
      title: page.title,
      status: STATUS_LABEL[page.status],
      updated: page.updatedAt.getTime(),
    },
    cells: {
      title: (
        <>
          <Link href={`/admin/pages/${page.id}`} className="font-semibold hover:text-brand">
            {page.title}
          </Link>
          <div className="mt-0.5 font-mono text-xs text-ink-muted">
            /halaman/{page.slug}
          </div>
        </>
      ),
      status: (
        <Badge variant={page.status === "PUBLISHED" ? "default" : "secondary"}>
          {STATUS_LABEL[page.status]}
        </Badge>
      ),
      updated: (
        <span className="whitespace-nowrap text-ink-muted">
          {formatDateTime(page.updatedAt.toISOString())}
        </span>
      ),
    },
  }));

  return (
    <div>
      <AdminHeader
        title="Halaman"
        description="Konten untuk tautan footer seperti Tentang Kami, Redaksi, dan Kebijakan Privasi. Halaman terbit dapat dibuka di /halaman/<slug>."
        action={
          <Button asChild>
            <Link href="/admin/pages/new">Halaman baru</Link>
          </Button>
        }
      />

      <DataTable
        columns={COLUMNS}
        rows={rows}
        searchPlaceholder="Cari halaman…"
        emptyMessage="Belum ada halaman. Buat halaman baru untuk mengisi tautan footer."
        initialSort={{ key: "updated", direction: "desc" }}
        initialPageSize={10}
      />
    </div>
  );
}
