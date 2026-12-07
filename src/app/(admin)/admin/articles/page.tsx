import { connection } from "next/server";

// Sibling navigations between admin pages are still validated, so each page opts
// out individually; the layout flag only covers entering the panel.
export const instant = false;

import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/dal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateTime } from "@/lib/format";
import type { ArticleStatus } from "@/generated/prisma/enums";
import { AdminHeader } from "../components/admin-shell";

const STATUSES: { value: ArticleStatus | "ALL"; label: string }[] = [
  { value: "ALL", label: "Semua" },
  { value: "DRAFT", label: "Draf" },
  { value: "IN_REVIEW", label: "Ditinjau" },
  { value: "PUBLISHED", label: "Terbit" },
  { value: "ARCHIVED", label: "Arsip" },
];

const STATUS_LABEL: Record<ArticleStatus, string> = {
  DRAFT: "Draf",
  IN_REVIEW: "Ditinjau",
  PUBLISHED: "Terbit",
  ARCHIVED: "Arsip",
};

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
      ...(query
        ? {
            OR: [
              { title: { contains: query, mode: "insensitive" } },
              { slug: { contains: query, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: { updatedAt: "desc" },
    take: 100,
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

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <nav aria-label="Filter status" className="flex flex-wrap gap-1">
          {STATUSES.map((item) => {
            const active = statusFilter === item.value;
            const params = new URLSearchParams();
            if (item.value !== "ALL") params.set("status", item.value);
            if (query) params.set("q", query);
            const href = params.toString() ? `/admin/articles?${params}` : "/admin/articles";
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

        <form action="/admin/articles" className="ml-auto flex items-center gap-2">
          {statusFilter !== "ALL" && <input type="hidden" name="status" value={statusFilter} />}
          <Input
            type="search"
            name="q"
            defaultValue={query}
            placeholder="Cari judul atau slug…"
            className="w-56"
            aria-label="Cari artikel"
          />
          <Button type="submit" variant="outline">
            Cari
          </Button>
        </form>
      </div>

      <div className="overflow-hidden rounded-xl border border-line bg-surface">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Judul</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Kategori</TableHead>
              <TableHead>Penulis</TableHead>
              <TableHead>Diperbarui</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {articles.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="py-10 text-center text-ink-muted">
                  Tidak ada artikel untuk filter ini.
                </TableCell>
              </TableRow>
            )}
            {articles.map((article) => (
              <TableRow key={article.id}>
                <TableCell>
                  <Link
                    href={`/admin/articles/${article.id}`}
                    className="font-semibold hover:text-brand"
                  >
                    {article.title}
                  </Link>
                  <div className="mt-0.5 font-mono text-xs text-ink-muted">/{article.slug}</div>
                </TableCell>
                <TableCell>
                  <Badge variant={article.status === "PUBLISHED" ? "default" : "secondary"}>
                    {STATUS_LABEL[article.status]}
                  </Badge>
                </TableCell>
                <TableCell className="text-ink-soft">{article.category.name}</TableCell>
                <TableCell className="text-ink-soft">{article.author.name}</TableCell>
                <TableCell className="whitespace-nowrap text-ink-muted">
                  {formatDateTime((article.publishedAt ?? article.updatedAt).toISOString())}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
