import { connection } from "next/server";

// Sibling navigations between admin pages are still validated, so each page opts
// out individually; the layout flag only covers entering the panel.
export const instant = false;

import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/dal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import type { ArticleStatus } from "@/generated/prisma/enums";
import { AdminHeader } from "../components/admin-shell";
import {
  DataTable,
  type DataTableColumn,
  type DataTableRow,
} from "../components/data-table";

const STATUSES: { value: ArticleStatus | "ALL"; label: string }[] = [
  { value: "ALL", label: "Semua" },
  { value: "DRAFT", label: "Draf" },
  { value: "IN_REVIEW", label: "Ditinjau" },
  { value: "SCHEDULED", label: "Terjadwal" },
  { value: "PUBLISHED", label: "Terbit" },
  { value: "ARCHIVED", label: "Arsip" },
];

const STATUS_LABEL: Record<ArticleStatus, string> = {
  DRAFT: "Draf",
  IN_REVIEW: "Ditinjau",
  SCHEDULED: "Terjadwal",
  PUBLISHED: "Terbit",
  ARCHIVED: "Arsip",
};

const COLUMNS: DataTableColumn[] = [
  { key: "title", header: "Judul", sortable: true },
  { key: "status", header: "Status", sortable: true },
  { key: "category", header: "Kategori", sortable: true },
  { key: "author", header: "Penulis", sortable: true },
  { key: "updated", header: "Diperbarui", sortable: true },
];

export default async function AdminArticlesPage({
  searchParams,
}: PageProps<"/admin/articles">) {
  await connection();
  await requireRole("ADMIN", "WRITER", "REVIEWER");
  const { status, q } = await searchParams;
  const statusFilter = (Array.isArray(status) ? status[0] : status) ?? "ALL";
  const query = (Array.isArray(q) ? q[0] : q ?? "").trim();

  const articles = await prisma.article.findMany({
    where: {
      ...(statusFilter !== "ALL" ? { status: statusFilter as ArticleStatus } : {}),
    },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      slug: true,
      title: true,
      status: true,
      updatedAt: true,
      publishedAt: true,
      category: { select: { name: true } },
      author: { select: { name: true } },
    },
  });

  const rows: DataTableRow[] = articles.map((article) => {
    const date = article.publishedAt ?? article.updatedAt;
    return {
      id: article.id,
      searchText: [article.title, article.slug, STATUS_LABEL[article.status], article.category.name, article.author.name].join(
        " ",
      ),
      sortValues: {
        title: article.title,
        status: STATUS_LABEL[article.status],
        category: article.category.name,
        author: article.author.name,
        updated: date.getTime(),
      },
      cells: {
        title: (
          <>
            <Link
              href={`/admin/articles/${article.id}`}
              className="font-semibold hover:text-brand"
            >
              {article.title}
            </Link>
            <div className="mt-0.5 font-mono text-xs text-ink-muted">
              /{article.slug}
            </div>
          </>
        ),
        status: (
          <Badge variant={article.status === "PUBLISHED" ? "default" : "secondary"}>
            {STATUS_LABEL[article.status]}
          </Badge>
        ),
        category: <span className="text-ink-soft">{article.category.name}</span>,
        author: <span className="text-ink-soft">{article.author.name}</span>,
        updated: (
          <span className="whitespace-nowrap text-ink-muted">
            {formatDateTime(date.toISOString())}
          </span>
        ),
      },
    };
  });

  const filterNav = (
    <nav aria-label="Filter status" className="flex flex-wrap gap-1">
      {STATUSES.map((item) => {
        const active = statusFilter === item.value;
        const params = new URLSearchParams();
        if (item.value !== "ALL") params.set("status", item.value);
        const href = params.toString()
          ? `/admin/articles?${params}`
          : "/admin/articles";
        return (
          <Link
            key={item.value}
            href={href}
            className={`rounded-md border px-3 py-1.5 text-sm font-semibold transition-colors ${
              active
                ? "border-ink bg-ink text-white"
                : "border-line-strong bg-surface text-ink-soft hover:border-ink"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div>
      <AdminHeader
        title="Artikel"
        description={`${articles.length} artikel`}
        action={
          <Button asChild>
            <Link href="/admin/articles/new">Artikel baru</Link>
          </Button>
        }
      />

      <DataTable
        key={statusFilter}
        columns={COLUMNS}
        rows={rows}
        toolbar={filterNav}
        searchPlaceholder="Cari judul, slug, penulis…"
        emptyMessage="Tidak ada artikel untuk filter ini."
        initialQuery={query}
        initialSort={{ key: "updated", direction: "desc" }}
      />
    </div>
  );
}
