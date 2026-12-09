import { connection } from "next/server";
import Link from "next/link";

export const instant = false;

import { requireRole } from "@/lib/auth/dal";
import { prisma } from "@/lib/prisma";
import { formatDateTime } from "@/lib/format";
import { AdminHeader } from "@/app/(admin)/admin/components/admin-shell";
import { NEWS_CATEGORY_SLUGS } from "@/lib/news/types";
import { KandidatActions } from "./kandidat-actions";

const PAGE_SIZE = 50;

const STATUS_LABELS: Record<string, string> = {
  NEW: "Baru",
  VERIFIED: "Terverifikasi",
  REJECTED: "Ditolak",
  USED: "Sudah dibuatkan artikel",
};

const VERIFICATION_LABELS: Record<string, string> = {
  UNVERIFIED: "Belum terverifikasi",
  SINGLE_SOURCE: "Satu sumber",
  CROSS_CHECKED: "Silang ≥2 sumber",
  NEEDS_REVIEW: "Perlu cek",
};

function badgeClass(status: string): string {
  switch (status) {
    case "VERIFIED":
    case "CROSS_CHECKED":
      return "bg-emerald-100 text-emerald-900";
    case "REJECTED":
      return "bg-red-100 text-red-800";
    case "USED":
      return "bg-surface-muted text-ink-soft";
    case "SINGLE_SOURCE":
      return "bg-amber-100 text-amber-900";
    default:
      return "bg-brand/10 text-brand-dark";
  }
}

export default async function AdminKandidatPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  await requireRole("ADMIN");

  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim() : "";
  const kategori = typeof params.kategori === "string" ? params.kategori : "";
  const status = typeof params.status === "string" ? params.status : "";
  const page = Math.max(0, Number(params.page ?? 0) || 0);

  const where = {
    ...(kategori ? { categorySlug: kategori } : {}),
    ...(status ? { status: status as never } : {}),
    ...(q
      ? {
          OR: [
            { originalTitle: { contains: q, mode: "insensitive" as const } },
            { editorialTitle: { contains: q, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const [candidates, total, counts] = await Promise.all([
    prisma.newsCandidate.findMany({
      where,
      include: {
        sources: { select: { outletName: true, title: true, url: true } },
        article: { select: { id: true, slug: true } },
      },
      orderBy: [{ trendingScore: "desc" }, { relevanceScore: "desc" }, { publishedAt: "desc" }],
      take: PAGE_SIZE,
      skip: page * PAGE_SIZE,
    }),
    prisma.newsCandidate.count({ where }),
    prisma.newsCandidate.groupBy({ by: ["status"], _count: true }),
  ]);

  const eligible = candidates.filter((c) => {
    const outlets = new Set(c.sources.map((s) => s.outletName.toLowerCase()));
    return outlets.size >= 2 && !c.article;
  }).length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const countByStatus = new Map(counts.map((c) => [c.status, c._count]));

  const pageHref = (next: number) => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (kategori) sp.set("kategori", kategori);
    if (status) sp.set("status", status);
    sp.set("page", String(next));
    return `/admin/kandidat?${sp.toString()}`;
  };

  return (
    <div className="space-y-6">
      <AdminHeader
        title="Kandidat Berita"
        description="Antrean cerita dari ingestion RSS. Verifikasi dua sumber independen, lalu buat draft — hasil AI selalu masuk sebagai DRAFT untuk review editor."
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {(["NEW", "VERIFIED", "USED", "REJECTED"] as const).map((s) => (
          <div key={s} className="rounded-xl border border-line bg-surface px-4 py-3">
            <p className="text-xs uppercase tracking-wide text-ink-muted">{STATUS_LABELS[s]}</p>
            <p className="mt-1 text-2xl font-bold text-ink">{countByStatus.get(s) ?? 0}</p>
          </div>
        ))}
      </div>

      <form method="get" className="flex flex-wrap items-end gap-2 rounded-xl border border-line bg-surface p-4">
        <label className="space-y-1 text-xs font-semibold text-ink-soft">
          Cari judul
          <input
            name="q"
            defaultValue={q}
            placeholder="Kata kunci…"
            className="block h-9 w-56 rounded-md border border-line bg-surface px-3 text-sm font-normal"
          />
        </label>
        <label className="space-y-1 text-xs font-semibold text-ink-soft">
          Kategori
          <select name="kategori" defaultValue={kategori} className="block h-9 rounded-md border border-line bg-surface px-3 text-sm font-normal">
            <option value="">Semua kategori</option>
            {NEWS_CATEGORY_SLUGS.map((slug) => (
              <option key={slug} value={slug}>
                {slug}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-xs font-semibold text-ink-soft">
          Status
          <select name="status" defaultValue={status} className="block h-9 rounded-md border border-line bg-surface px-3 text-sm font-normal">
            <option value="">Semua status</option>
            {Object.entries(STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="h-9 rounded-md bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-dark">
          Saring
        </button>
        <p className="ml-auto text-sm text-ink-muted">
          {total} kandidat · {eligible} layak draft AI di halaman ini
        </p>
      </form>

      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="w-full min-w-[880px] text-left text-sm">
          <thead>
            <tr className="border-b border-line text-xs uppercase tracking-wide text-ink-muted">
              <th className="px-4 py-3">Judul &amp; sumber</th>
              <th className="px-4 py-3">Skor</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {candidates.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-10 text-center text-ink-muted">
                  Tidak ada kandidat untuk saringan ini. Jalankan <code>npm run news:ingest</code> untuk mengisi antrean.
                </td>
              </tr>
            )}
            {candidates.map((candidate) => {
              const outlets = [...new Set(candidate.sources.map((s) => s.outletName))];
              const multiSource = outlets.length >= 2;
              return (
                <tr key={candidate.id} className="border-b border-line align-top last:border-0">
                  <td className="max-w-md px-4 py-3">
                    <p className="font-semibold leading-snug text-ink">
                      {candidate.editorialTitle?.trim() || candidate.originalTitle}
                    </p>
                    <p className="mt-1 text-xs text-ink-muted">
                      {candidate.categorySlug} · {formatDateTime(candidate.publishedAt.toISOString())}
                    </p>
                    <p className="mt-1.5 text-xs text-ink-soft">
                      {outlets.length} media: {outlets.join(", ") || "—"}
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${badgeClass(candidate.status)}`}>
                        {STATUS_LABELS[candidate.status] ?? candidate.status}
                      </span>
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${badgeClass(candidate.verification)}`}>
                        {VERIFICATION_LABELS[candidate.verification] ?? candidate.verification}
                      </span>
                      {multiSource && !candidate.article && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-900">
                          Layak draft AI
                        </span>
                      )}
                    </div>
                    {candidate.summary && (
                      <p className="mt-1.5 line-clamp-2 text-xs text-ink-muted">{candidate.summary}</p>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-ink-soft">
                    <p>Tren: <strong className="text-ink">{Math.round(candidate.trendingScore)}</strong></p>
                    <p>Relevansi: {Math.round(candidate.relevanceScore)}</p>
                    <p>Popularitas: {Math.round(candidate.popularityScore)}</p>
                    <p>Cakupan: {Math.round(candidate.coverageScore)}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-ink-muted">
                    <p>{candidate.sources.length} baris sumber</p>
                    <p className="mt-1">
                      <a
                        href={candidate.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-brand underline underline-offset-2"
                      >
                        Kandidat asli
                      </a>
                    </p>
                    <ul className="mt-1.5 space-y-0.5">
                      {candidate.sources.slice(0, 4).map((source, i) => (
                        <li key={i} className="max-w-[260px] truncate">
                          <a
                            href={source.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-brand hover:underline"
                            title={source.title}
                          >
                            {source.outletName} — {source.title}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </td>
                  <td className="px-4 py-3">
                    <KandidatActions
                      id={candidate.id}
                      status={candidate.status}
                      hasArticle={Boolean(candidate.article)}
                      articleSlug={candidate.article?.slug ?? null}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-sm text-ink-muted">
        <p>
          Halaman {page + 1} dari {totalPages}
        </p>
        <div className="flex gap-2">
          {page > 0 ? (
            <Link href={pageHref(page - 1)} className="rounded-md border border-line bg-surface px-3 py-1.5 font-semibold text-ink hover:bg-surface-muted">
              Sebelumnya
            </Link>
          ) : (
            <span className="rounded-md border border-line px-3 py-1.5 opacity-40">Sebelumnya</span>
          )}
          {page < totalPages - 1 ? (
            <Link href={pageHref(page + 1)} className="rounded-md border border-line bg-surface px-3 py-1.5 font-semibold text-ink hover:bg-surface-muted">
              Berikutnya
            </Link>
          ) : (
            <span className="rounded-md border border-line px-3 py-1.5 opacity-40">Berikutnya</span>
          )}
        </div>
      </div>
    </div>
  );
}
