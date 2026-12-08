import { connection } from "next/server";

export const instant = false;

import Link from "next/link";
import {
  Newspaper,
  FileEdit,
  Image as ImageIcon,
  Tags,
  FolderTree,
  Users,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth/dal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import type { ArticleStatus } from "@/generated/prisma/enums";
import { AdminHeader } from "./components/admin-shell";
import { TrendChart, CategoryBars } from "./components/charts";

const STATUS_LABEL: Record<ArticleStatus, string> = {
  DRAFT: "Draf",
  IN_REVIEW: "Ditinjau",
  PUBLISHED: "Terbit",
  ARCHIVED: "Arsip",
};

const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

function Stat({
  icon: Icon,
  label,
  value,
  href,
  delta,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: number | string;
  href: string;
  delta?: number;
}) {
  const DeltaIcon = delta == null || delta === 0 ? Minus : delta > 0 ? ArrowUpRight : ArrowDownRight;

  return (
    <Link
      href={href}
      className="group rounded-xl border border-line bg-surface p-5 transition-colors hover:border-line-strong"
    >
      <div className="flex items-center justify-between">
        <span className="flex size-8 items-center justify-center rounded-lg bg-surface-muted text-ink-soft">
          <Icon className="size-4" />
        </span>
        {delta != null && (
          <span className="flex items-center gap-0.5 text-xs font-medium text-ink-muted">
            <DeltaIcon className="size-3.5" />
            {Math.abs(delta)}%
          </span>
        )}
      </div>
      <p className="mt-4 text-3xl font-bold tracking-tight text-ink tabular-nums">{value}</p>
      <p className="mt-1 text-sm text-ink-muted">{label}</p>
    </Link>
  );
}

export default async function AdminDashboardPage() {
  await connection();
  const user = await getCurrentUser();
  const isAdmin = user.role === "ADMIN";

  const now = new Date();
  const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);

  const [
    published,
    drafts,
    inReview,
    categories,
    topics,
    media,
    users,
    recent,
    recentlyPublished,
    categoryCounts,
  ] = await Promise.all([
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
    prisma.article.findMany({
      where: { status: "PUBLISHED", publishedAt: { gte: sixMonthsAgo } },
      select: { publishedAt: true },
    }),
    prisma.category.findMany({
      select: { name: true, _count: { select: { articles: true } } },
      orderBy: { articles: { _count: "desc" } },
      take: 5,
    }),
  ]);

  // Bucket the last six months, oldest first, so the trend line reads left-to-right.
  const monthStarts = Array.from({ length: 6 }, (_, i) => new Date(now.getFullYear(), now.getMonth() - 5 + i, 1));
  const monthCounts = monthStarts.map(() => 0);
  for (const { publishedAt } of recentlyPublished) {
    if (!publishedAt) continue;
    const idx = monthStarts.findIndex(
      (d) => d.getFullYear() === publishedAt.getFullYear() && d.getMonth() === publishedAt.getMonth(),
    );
    if (idx >= 0) monthCounts[idx]++;
  }
  const trendData = monthStarts.map((d, i) => ({ label: MONTH_SHORT[d.getMonth()], value: monthCounts[i] }));

  const thisMonth = monthCounts[5];
  const lastMonth = monthCounts[4];
  const publishedDelta =
    lastMonth === 0 ? (thisMonth > 0 ? 100 : 0) : Math.round(((thisMonth - lastMonth) / lastMonth) * 100);

  const categoryData = categoryCounts.map((c) => ({ label: c.name, value: c._count.articles }));

  const hour = now.getHours();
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
        <Stat
          icon={Newspaper}
          label="Terbit"
          value={published}
          href="/admin/articles?status=PUBLISHED"
          delta={publishedDelta}
        />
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

      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-5">
        <section className="rounded-xl border border-line bg-surface p-5 lg:col-span-3">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-ink">Artikel diterbitkan</h2>
              <p className="text-xs text-ink-muted">6 bulan terakhir</p>
            </div>
            <p className="text-2xl font-bold tabular-nums text-ink">{thisMonth}</p>
          </div>
          <TrendChart data={trendData} />
        </section>

        <section className="rounded-xl border border-line bg-surface p-5 lg:col-span-2">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-ink">Distribusi kategori</h2>
            <p className="text-xs text-ink-muted">Artikel per kategori teratas</p>
          </div>
          <CategoryBars data={categoryData} />
        </section>
      </div>

      <section className="mt-6">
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
