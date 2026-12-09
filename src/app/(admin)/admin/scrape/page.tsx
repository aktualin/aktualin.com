import { connection } from "next/server";
import { requireRole } from "@/lib/auth/dal";
import { prisma } from "@/lib/prisma";
import { AdminHeader } from "@/app/(admin)/admin/components/admin-shell";
import { ScrapeClient } from "./scrape-client";
import { telegramConfigured } from "@/lib/telegram";

export const instant = false;

export default async function AdminScrapePage() {
  await connection();
  await requireRole("ADMIN");

  const [sources, categories, runs] = await Promise.all([
    prisma.scrapeSource.findMany({ orderBy: { createdAt: "desc" } }),
    prisma.category.findMany({ where: { isActive: true }, orderBy: [{ order: "asc" }, { name: "asc" }], select: { slug: true, name: true } }),
    prisma.scrapeRun.findMany({ orderBy: { startedAt: "desc" }, take: 20, include: { source: { select: { name: true } } } }),
  ]);

  const tg = telegramConfigured();

  return (
    <div className="space-y-6">
      <AdminHeader
        title="Scrape Harian"
        description="Ambil berita viral otomatis (SerpAPI / halaman web), buat artikel kutipan+link sumber, langsung tayang. Tanpa LLM. Cron: 07:00 WIB (00:00 UTC) 1x/hari."
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-line bg-surface px-4 py-3">
          <p className="text-xs uppercase tracking-wide text-ink-muted">Telegram</p>
          <p className={`mt-1 text-sm font-bold ${tg ? "text-emerald-700" : "text-red-700"}`}>{tg ? "Terkonfigurasi" : "Belum dikonfigurasi"}</p>
          <p className="text-[11px] text-ink-muted">TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID</p>
        </div>
        <div className="rounded-xl border border-line bg-surface px-4 py-3">
          <p className="text-xs uppercase tracking-wide text-ink-muted">Jadwal Cron</p>
          <p className="mt-1 text-sm font-bold text-ink">07:00 WIB / hari</p>
          <p className="text-[11px] text-ink-muted">pg_cron: 0 0 * * * (UTC) → /api/cron/scrape-daily</p>
        </div>
        <div className="rounded-xl border border-line bg-surface px-4 py-3">
          <p className="text-xs uppercase tracking-wide text-ink-muted">Batas harian</p>
          <p className="mt-1 text-sm font-bold text-ink">{process.env.SCRAPER_DAILY_CAP || "50"} artikel</p>
          <p className="text-[11px] text-ink-muted">Env: SCRAPER_DAILY_CAP</p>
        </div>
      </div>

      <ScrapeClient
        sources={sources.map((s) => ({
          id: s.id, name: s.name, kind: s.kind, target: s.target, categorySlug: s.categorySlug,
          linkSelector: s.linkSelector, contentSelector: s.contentSelector, maxItems: s.maxItems,
          allowFullText: s.allowFullText, isActive: s.isActive,
          lastRunAt: s.lastRunAt?.toISOString() ?? null, lastError: s.lastError,
        }))}
        categories={categories}
      />

      <div className="space-y-3">
        <h2 className="text-base font-bold text-ink">Riwayat run</h2>
        <div className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="min-w-full text-sm">
            <thead className="bg-surface-muted text-left text-xs uppercase tracking-wide text-ink-muted">
              <tr>
                <th className="px-3 py-2">Waktu</th>
                <th className="px-3 py-2">Sumber</th>
                <th className="px-3 py-2">Trigger</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Hasil</th>
                <th className="px-3 py-2">Error</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.id} className="border-t border-line align-top">
                  <td className="px-3 py-2 text-xs text-ink-muted whitespace-nowrap">{r.startedAt.toLocaleString("id-ID")}</td>
                  <td className="px-3 py-2 text-xs">{r.source?.name ?? "(semua)"}</td>
                  <td className="px-3 py-2 text-xs">{r.trigger}</td>
                  <td className="px-3 py-2 text-xs font-semibold">{r.status}</td>
                  <td className="px-3 py-2 text-xs">found {r.found} · tayang {r.published} · gagal {r.failed}</td>
                  <td className="px-3 py-2 text-xs text-red-700 max-w-xs">{r.error?.slice(0, 140) ?? ""}</td>
                </tr>
              ))}
              {runs.length === 0 && <tr><td colSpan={6} className="px-3 py-6 text-center text-sm text-ink-muted">Belum ada run.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
