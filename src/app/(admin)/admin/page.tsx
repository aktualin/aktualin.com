import { connection } from "next/server";

export const instant = false;

import Link from "next/link";
import {
  Newspaper,
  FileEdit,
  Eye,
  ShieldCheck,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
  TrendingUp,
  CalendarDays,
} from "lucide-react";
import { cn } from "cn";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth/dal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import type { ArticleStatus } from "@/generated/prisma/enums";
import { AdminHeader } from "./components/admin-shell";
import { Sparkline } from "./components/charts";
import {
  CategoryBarChart,
  ContributorBarChart,
  MediaDonut,
  PublicationAreaChart,
  StatusDonut,
  TopicRadarChart,
  ViewsAreaChart,
  type AuthorPoint,
  type CategoryPoint,
  type MediaSlice,
  type MonthPoint,
  type StatusSlice,
  type TopicPoint,
} from "./components/dashboard-charts";

const STATUS_LABEL: Record<ArticleStatus, string> = {
  DRAFT: "Draf",
  IN_REVIEW: "Ditinjau",
  PUBLISHED: "Terbit",
  ARCHIVED: "Arsip",
};

const STATUS_COLOR: Record<ArticleStatus, string> = {
  PUBLISHED: "var(--chart-1)",
  IN_REVIEW: "var(--chart-4)",
  DRAFT: "var(--chart-2)",
  ARCHIVED: "var(--color-line-strong)",
};

const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

function monthKey(date: Date) {
  return date.getFullYear() * 12 + date.getMonth();
}

function formatCompact(value: number) {
  return value.toLocaleString("id-ID");
}

function DeltaPill({ delta }: { delta: number }) {
  const Icon = delta === 0 ? Minus : delta > 0 ? ArrowUpRight : ArrowDownRight;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums",
        delta > 0 && "bg-emerald-50 text-emerald-700",
        delta < 0 && "bg-red-50 text-red-600",
        delta === 0 && "bg-surface-muted text-ink-muted",
      )}
    >
      <Icon className="size-3" />
      {Math.abs(delta)}%
    </span>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  href,
  delta,
  spark,
  tone,
  sparkId,
  hint,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: number | string;
  href: string;
  delta?: number;
  spark: number[];
  tone: "brand" | "blue" | "teal" | "amber" | "violet";
  sparkId: string;
  hint: string;
}) {
  const tint = {
    brand: "bg-brand-tint text-brand",
    blue: "bg-blue-50 text-blue-600",
    teal: "bg-teal-50 text-teal-600",
    amber: "bg-amber-50 text-amber-600",
    violet: "bg-violet-50 text-violet-600",
  }[tone];

  return (
    <Link
      href={href}
      className="group flex flex-col justify-between rounded-2xl border border-line bg-surface p-5 transition-all hover:-translate-y-0.5 hover:border-line-strong hover:shadow-[0_8px_24px_-12px_rgba(16,24,40,0.18)]"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className={cn("flex size-8 items-center justify-center rounded-lg", tint)}>
            <Icon className="size-4" />
          </span>
          <span className="text-sm font-medium text-ink-soft">{label}</span>
        </div>
        {delta != null && <DeltaPill delta={delta} />}
      </div>

      <div className="mt-4 flex items-end justify-between gap-4">
        <div>
          <p className="text-3xl font-bold tracking-tight tabular-nums text-ink">{value}</p>
          <p className="mt-0.5 text-[11px] text-ink-muted">{hint}</p>
        </div>
        <div className="w-24 shrink-0 lg:w-28">
          <Sparkline data={spark} tone={tone} id={sparkId} />
        </div>
      </div>
    </Link>
  );
}

function Panel({
  title,
  subtitle,
  action,
  className,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      className={cn(
        "flex flex-col rounded-2xl border border-line bg-surface p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]",
        className,
      )}
    >
      <header className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-ink">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs text-ink-muted">{subtitle}</p>}
        </div>
        {action}
      </header>
      <div className="flex-1">{children}</div>
    </section>
  );
}

export default async function AdminDashboardPage() {
  await connection();
  const user = await getCurrentUser();
  const isAdmin = user.role === "ADMIN";

  const now = new Date();
  const windowStart = new Date(now.getFullYear(), now.getMonth() - 11, 1);

  const [
    statusGroups,
    articles,
    categories,
    topics,
    mediaGroups,
    recent,
    viewsAgg,
    authorGroups,
    staff,
  ] = await Promise.all([
    prisma.article.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.article.findMany({
      where: {
        OR: [{ createdAt: { gte: windowStart } }, { publishedAt: { gte: windowStart } }],
      },
      select: {
        status: true,
        createdAt: true,
        publishedAt: true,
        views: true,
        categoryId: true,
      },
    }),
    prisma.category.findMany({
      select: {
        id: true,
        name: true,
        _count: { select: { articles: true } },
      },
      orderBy: { articles: { _count: "desc" } },
      take: 6,
    }),
    prisma.topic.findMany({
      select: { name: true, _count: { select: { articles: true } } },
      orderBy: { articles: { _count: "desc" } },
      take: 6,
    }),
    prisma.mediaAsset.groupBy({
      by: ["kind"],
      _count: { _all: true },
      _sum: { byteSize: true },
    }),
    prisma.article.findMany({
      orderBy: { updatedAt: "desc" },
      take: 6,
      select: {
        id: true,
        title: true,
        status: true,
        updatedAt: true,
        category: { select: { name: true } },
        author: { select: { name: true } },
      },
    }),
    prisma.article.aggregate({ _sum: { views: true } }),
    prisma.article.groupBy({
      by: ["authorId", "status"],
      _count: { _all: true },
    }),
    prisma.user.findMany({ select: { id: true, name: true } }),
  ]);

  // ---- Monthly buckets (oldest first) -------------------------------------
  const monthStarts = Array.from({ length: 12 }, (_, i) => new Date(now.getFullYear(), now.getMonth() - 11 + i, 1));
  const monthIndex = new Map(monthStarts.map((d, i) => [monthKey(d), i]));

  const monthly: MonthPoint[] = monthStarts.map((d) => ({
    month: MONTH_SHORT[d.getMonth()],
    published: 0,
    review: 0,
    draft: 0,
    views: 0,
  }));

  for (const article of articles) {
    const createdIdx = monthIndex.get(monthKey(article.createdAt));
    if (createdIdx != null) {
      if (article.status === "IN_REVIEW") monthly[createdIdx].review++;
      else if (article.status === "DRAFT") monthly[createdIdx].draft++;
    }

    if (article.publishedAt) {
      const publishedIdx = monthIndex.get(monthKey(article.publishedAt));
      if (publishedIdx != null) {
        monthly[publishedIdx].published++;
        monthly[publishedIdx].views += article.views;
      }
    }
  }

  const statusCount = (status: ArticleStatus) =>
    statusGroups.find((group) => group.status === status)?._count._all ?? 0;

  const published = statusCount("PUBLISHED");
  const drafts = statusCount("DRAFT");
  const inReview = statusCount("IN_REVIEW");
  const archived = statusCount("ARCHIVED");
  const totalViews = viewsAgg._sum.views ?? 0;

  const lastMonth = monthly[11];
  const prevMonth = monthly[10];
  const delta = (current: number, previous: number) =>
    previous === 0 ? (current > 0 ? 100 : 0) : Math.round(((current - previous) / previous) * 100);

  // ---- Status mix ----------------------------------------------------------
  const statusSlices: StatusSlice[] = [
    { key: "PUBLISHED", label: "Terbit", value: published, color: STATUS_COLOR["PUBLISHED"] },
    { key: "IN_REVIEW", label: "Ditinjau", value: inReview, color: STATUS_COLOR["IN_REVIEW"] },
    { key: "DRAFT", label: "Draf", value: drafts, color: STATUS_COLOR["DRAFT"] },
    { key: "ARCHIVED", label: "Arsip", value: archived, color: STATUS_COLOR["ARCHIVED"] },
  ];
  const totalArticles = statusSlices.reduce((sum, slice) => sum + slice.value, 0);

  // ---- Categories: total + published for a stacked bar ---------------------
  const publishedByCategory = new Map(
    articles
      .filter((article) => article.status === "PUBLISHED")
      .reduce((map, article) => {
        map.set(article.categoryId, (map.get(article.categoryId) ?? 0) + 1);
        return map;
      }, new Map<string, number>()),
  );

  const categoryData: CategoryPoint[] = categories.map((category) => ({
    name: category.name,
    total: category._count.articles,
    published: publishedByCategory.get(category.id) ?? 0,
  }));

  // ---- Contributors --------------------------------------------------------
  const authorName = new Map(staff.map((person) => [person.id, person.name]));
  const perAuthor = new Map<string, { published: number; draft: number }>();
  for (const row of authorGroups) {
    if (row.status !== "PUBLISHED" && row.status !== "DRAFT" && row.status !== "IN_REVIEW") continue;
    const entry = perAuthor.get(row.authorId) ?? { published: 0, draft: 0 };
    if (row.status === "PUBLISHED") entry.published += row._count._all;
    else entry.draft += row._count._all;
    perAuthor.set(row.authorId, entry);
  }

  const contributorData: AuthorPoint[] = [...perAuthor.entries()]
    .map(([id, counts]) => ({
      name: (authorName.get(id) ?? "Tanpa nama").split(" ")[0],
      ...counts,
    }))
    .sort((a, b) => b.published + b.draft - (a.published + a.draft))
    .slice(0, 5);

  // ---- Topics radar --------------------------------------------------------
  const topicData: TopicPoint[] = topics
    .filter((topic) => topic._count.articles > 0)
    .map((topic) => ({
      topic: topic.name.length > 12 ? `${topic.name.slice(0, 11)}…` : topic.name,
      total: topic._count.articles,
    }));

  // ---- Media ---------------------------------------------------------------
  const mediaSlices: MediaSlice[] = mediaGroups.map((group) => ({
    name: group.kind === "IMAGE" ? "Gambar" : "Video",
    value: group._count._all,
    bytes: group._sum.byteSize ?? 0,
    color: group.kind === "IMAGE" ? "var(--chart-3)" : "var(--chart-5)",
  }));
  const mediaTotal = mediaSlices.reduce((sum, slice) => sum + slice.value, 0);

  const hour = now.getHours();
  const greeting = hour < 11 ? "Selamat pagi" : hour < 15 ? "Selamat siang" : hour < 19 ? "Selamat sore" : "Selamat malam";

  return (
    <div>
      <AdminHeader
        title={`${greeting}, ${user.name.split(" ")[0]}`}
        description="Ringkasan isi situs, alur publikasi, dan apa yang terbaru."
        action={
          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-ink-muted sm:flex">
              <CalendarDays className="size-3.5" />
              {now.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}
            </span>
            <Button asChild>
              <Link href="/admin/articles/new">Artikel baru</Link>
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          icon={Newspaper}
          label="Terbit"
          value={formatCompact(published)}
          href="/admin/articles?status=PUBLISHED"
          delta={delta(lastMonth.published, prevMonth.published)}
          spark={monthly.map((m) => m.published)}
          tone="brand"
          sparkId="published"
          hint={`${lastMonth.published} bulan ini`}
        />
        <Stat
          icon={FileEdit}
          label="Draf"
          value={formatCompact(drafts)}
          href="/admin/articles?status=DRAFT"
          spark={monthly.map((m) => m.draft)}
          tone="blue"
          sparkId="draft"
          hint="Menunggu dilanjutkan"
        />
        <Stat
          icon={ShieldCheck}
          label="Ditinjau"
          value={formatCompact(inReview)}
          href="/admin/articles?status=IN_REVIEW"
          spark={monthly.map((m) => m.review)}
          tone="amber"
          sparkId="review"
          hint="Menunggu persetujuan"
        />
        <Stat
          icon={Eye}
          label="Total dibaca"
          value={totalViews.toLocaleString("id-ID")}
          href="/admin/articles?status=PUBLISHED"
          delta={delta(lastMonth.views, prevMonth.views)}
          spark={monthly.map((m) => m.views)}
          tone="teal"
          sparkId="views"
          hint={`${lastMonth.views.toLocaleString("id-ID")} bulan ini`}
        />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel
          className="lg:col-span-2"
          title="Alur publikasi"
          subtitle="Artikel terbit, ditinjau, dan draf — 12 bulan terakhir"
          action={
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-tint px-2.5 py-1 text-[11px] font-semibold text-brand">
              <TrendingUp className="size-3.5" />
              {lastMonth.published + lastMonth.review + lastMonth.draft} bulan ini
            </span>
          }
        >
          <PublicationAreaChart data={monthly} />
        </Panel>

        <Panel title="Komposisi status" subtitle="Seluruh artikel di newsroom">
          <StatusDonut data={statusSlices} total={totalArticles} caption="artikel" />
        </Panel>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel
          className="lg:col-span-2"
          title="Pembaca per bulan"
          subtitle="Akumulasi tayangan artikel yang terbit pada bulan tersebut"
          action={
            <p className="text-right">
              <span className="block text-lg font-bold leading-none tabular-nums text-ink">
                {totalViews.toLocaleString("id-ID")}
              </span>
              <span className="text-[10px] text-ink-muted">total tayangan</span>
            </p>
          }
        >
          <ViewsAreaChart data={monthly} />
        </Panel>

        <Panel title="Artikel per kategori" subtitle="Terkaya di atas, dipecah terbit vs belum">
          {categoryData.length > 0 ? (
            <CategoryBarChart data={categoryData} />
          ) : (
            <p className="text-sm text-ink-muted">Belum ada kategori.</p>
          )}
        </Panel>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel
          className="lg:col-span-2"
          title="Kontributor"
          subtitle="Lima penulis paling produktif — terbit vs belum terbit"
        >
          {contributorData.length > 0 ? (
            <ContributorBarChart data={contributorData} />
          ) : (
            <p className="text-sm text-ink-muted">Belum ada data kontributor.</p>
          )}
        </Panel>

        <Panel title="Sebaran topik" subtitle="Topik dengan artikel terbanyak">
          {topicData.length >= 3 ? (
            <TopicRadarChart data={topicData} />
          ) : (
            <ul className="space-y-3">
              {topics.map((topic) => (
                <li key={topic.name} className="flex items-center justify-between text-sm">
                  <span className="text-ink-soft">{topic.name}</span>
                  <span className="font-semibold tabular-nums text-ink">{topic._count.articles}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel
          className="lg:col-span-2"
          title="Baru diperbarui"
          subtitle="Enam artikel terakhir yang disentuh redaksi"
          action={
            <Link href="/admin/articles" className="text-xs font-semibold text-brand hover:text-brand-dark">
              Semua artikel
            </Link>
          }
        >
          <ul className="divide-y divide-line">
            {recent.map((article) => (
              <li key={article.id}>
                <Link
                  href={`/admin/articles/${article.id}`}
                  className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-surface-muted"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink">{article.title}</span>
                    <span className="text-[11px] text-ink-muted">
                      {article.category.name} · {article.author.name} · {formatDateTime(article.updatedAt.toISOString())}
                    </span>
                  </span>
                  <Badge variant={article.status === "PUBLISHED" ? "default" : "secondary"}>
                    {STATUS_LABEL[article.status]}
                  </Badge>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="Pustaka media" subtitle="Gambar dan video yang tersimpan">
          {mediaSlices.length > 0 ? (
            <MediaDonut data={mediaSlices} total={mediaTotal} />
          ) : (
            <p className="text-sm text-ink-muted">Belum ada media diunggah.</p>
          )}
        </Panel>
      </div>

      {isAdmin && (
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <QuickLink
            href="/admin/categories"
            label="Kelola kategori"
            description="Atur seksi dan sub-seksi navigasi"
          />
          <QuickLink
            href="/admin/topics"
            label="Kelola topik"
            description="Kurasi koleksi lintas kategori"
          />
          <QuickLink
            href="/admin/users"
            label="Kelola pengguna"
            description="Peran redaksi dan akses panel"
          />
        </div>
      )}
    </div>
  );
}

function QuickLink({ href, label, description }: { href: string; label: string; description: string }) {
  return (
    <Link
      href={href}
      className="group flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4 transition-colors hover:border-line-strong"
    >
      <span>
        <span className="block text-sm font-semibold text-ink">{label}</span>
        <span className="mt-0.5 block text-xs text-ink-muted">{description}</span>
      </span>
      <ArrowUpRight className="size-4 shrink-0 text-ink-muted transition-colors group-hover:text-brand" />
    </Link>
  );
}
