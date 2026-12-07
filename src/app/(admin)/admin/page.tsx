import { connection } from "next/server";

export const instant = false;

import Link from "next/link";
import { Newspaper, FileEdit, Image as ImageIcon, Tags, FolderTree, Users } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth/dal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import type { ArticleStatus } from "@/generated/prisma/enums";
import { AdminHeader } from "./components/admin-shell";

const STATUS_LABEL: Record<ArticleStatus, string> = {
  DRAFT: "Draf",
  IN_REVIEW: "Ditinjau",
  PUBLISHED: "Terbit",
  ARCHIVED: "Arsip",
};

function Stat({
  icon: Icon,
  label,
  value,
  href,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: number | string;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="group rounded-xl border border-line bg-surface p-5 transition-colors hover:border-ink"
    >
      <div className="flex items-center gap-2 text-ink-muted">
        <Icon className="size-4" />
        <span className="text-sm font-medium">{label}</span>
      </div>
      <p className="mt-3 text-3xl font-bold tracking-tight text-ink">{value}</p>
    </Link>
  );
}

export default async function AdminDashboardPage() {
  await connection();
  const user = await getCurrentUser();

  const [published, drafts, inReview, categories, topics, media, users, recent] =
    await Promise.all([
      prisma.article.count({ where: { status: "PUBLISHED" } }),
      prisma.article.count({ where: { status: "DRAFT" } }),
      prisma.article.count({ where: { status: "IN_REVIEW" } }),
      prisma.category.count(),
      prisma.topic.count(),
      prisma.mediaAsset.count(),
      prisma.user.count(),
      prisma.article.findMany({
        orderBy: { updatedAt: "desc" },
        take: 6,
        select: {
          id: true,
          title: true,
          status: true,
          updatedAt: true,
          author: { select: { name: true } },
        },
      }),
    ]);

  const isAdmin = user.role === "ADMIN";
  const hour = new Date().getHours();
  const greeting = hour < 11 ? "Selamat pagi" : hour < 15 ? "Selamat siang" : hour < 19 ? "Selamat sore" : "Selamat malam";

  return (
    <div>
      <AdminHeader
        title={`${greeting}, ${user.name.split(" ")[0]}`}
        description="Ringkasan isi situs dan apa yang terbaru."
        action={
          <Button asChild>
            <Link href="/admin/articles/new">Artikel baru</Link>
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        <Stat icon={Newspaper} label="Terbit" value={published} href="/admin/articles?status=PUBLISHED" />
        <Stat icon={FileEdit} label="Draf" value={drafts} href="/admin/articles?status=DRAFT" />
        <Stat icon={FileEdit} label="Ditinjau" value={inReview} href="/admin/articles?status=IN_REVIEW" />
        <Stat icon={ImageIcon} label="Media" value={media} href="/admin/media" />
        {isAdmin && (
          <>
            <Stat icon={FolderTree} label="Kategori" value={categories} href="/admin/categories" />
            <Stat icon={Tags} label="Topik" value={topics} href="/admin/topics" />
            <Stat icon={Users} label="Pengguna" value={users} href="/admin/users" />
          </>
        )}
      </div>

      <section className="mt-8">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold tracking-tight text-ink">Baru diperbarui</h2>
          <Link href="/admin/articles" className="text-sm font-semibold text-brand hover:text-brand-dark">
            Semua artikel
          </Link>
        </div>
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
          {recent.map((article) => (
            <li key={article.id}>
              <Link
                href={`/admin/articles/${article.id}`}
                className="flex items-center gap-4 px-4 py-3 transition-colors hover:bg-surface-muted"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-ink">{article.title}</span>
                  <span className="text-xs text-ink-muted">
                    {article.author.name} · {formatDateTime(article.updatedAt.toISOString())}
                  </span>
                </span>
                <Badge variant={article.status === "PUBLISHED" ? "default" : "secondary"}>
                  {STATUS_LABEL[article.status]}
                </Badge>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
