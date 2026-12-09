import { connection } from "next/server";

export const instant = false;

import { requireRole } from "@/lib/auth/dal";
import { prisma } from "@/lib/prisma";
import { formatDateTime } from "@/lib/format";
import { getEconomyData } from "@/lib/economy/queries";
import { AdminHeader } from "@/app/(admin)/admin/components/admin-shell";
import { EkonomiAdminForms } from "./ekonomi-forms";

const rupiah = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });

export default async function AdminEkonomiPage() {
  await connection();
  await requireRole("ADMIN");

  const [economy, indicators, rateCount, bounds] = await Promise.all([
    getEconomyData(30).catch(() => null),
    prisma.economicIndicator.findMany({
      orderBy: [{ key: "asc" }, { asOf: "desc" }],
      take: 60,
    }),
    prisma.exchangeRate.count(),
    prisma.exchangeRate.aggregate({
      where: { base: "USD", quote: "IDR", rateType: "MARKET" },
      _min: { date: true },
      _max: { date: true },
    }),
  ]);

  // Latest row per indicator key.
  const latestByKey = new Map<string, (typeof indicators)[number]>();
  for (const row of indicators) {
    if (!latestByKey.has(row.key)) latestByKey.set(row.key, row);
  }

  return (
    <div className="space-y-6">
      <AdminHeader
        title="Ekonomi"
        description="Sumber kebenaran dashboard /ekonomi/dashboard: histori kurs USD/IDR dan indikator resmi bertanggal. Angka tanpa sumber tidak pernah disimpan."
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-line bg-surface px-4 py-3">
          <p className="text-xs uppercase tracking-wide text-ink-muted">Kurs terakhir</p>
          <p className="mt-1 text-2xl font-bold text-ink">
            {economy?.latest ? `Rp ${rupiah.format(economy.latest.rate)}` : "—"}
          </p>
          <p className="text-xs text-ink-muted">
            {economy?.latest ? formatDateTime(economy.latest.date) : "belum ada data"}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-surface px-4 py-3">
          <p className="text-xs uppercase tracking-wide text-ink-muted">Observasi kurs</p>
          <p className="mt-1 text-2xl font-bold text-ink">{rateCount}</p>
          <p className="text-xs text-ink-muted">
            {bounds._min.date && bounds._max.date
              ? `${formatDateTime(bounds._min.date.toISOString())} s.d. ${formatDateTime(bounds._max.date.toISOString())}`
              : "histori kosong"}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-surface px-4 py-3">
          <p className="text-xs uppercase tracking-wide text-ink-muted">Perubahan 30 hari</p>
          <p className="mt-1 text-2xl font-bold text-ink">
            {economy?.changes.monthly
              ? `${economy.changes.monthly.percent >= 0 ? "+" : ""}${economy.changes.monthly.percent.toFixed(2)}%`
              : "—"}
          </p>
          <p className="text-xs text-ink-muted">
            {economy?.changes.monthly
              ? `dari Rp ${rupiah.format(economy.changes.monthly.fromRate)} (${economy.changes.monthly.fromDate})`
              : "data belum cukup"}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-surface px-4 py-3">
          <p className="text-xs uppercase tracking-wide text-ink-muted">Indikator resmi</p>
          <p className="mt-1 text-2xl font-bold text-ink">{latestByKey.size} seri</p>
          <p className="text-xs text-ink-muted">
            {economy?.sources.map((s) => s.name).filter(Boolean).join(", ") || "sumber kurs tercatat di dashboard"}
          </p>
        </div>
      </div>

      <EkonomiAdminForms
        indicators={indicators.map((row) => ({
          id: row.id,
          key: row.key,
          label: row.label,
          value: row.value,
          unit: row.unit,
          period: row.period,
          asOf: row.asOf.toISOString().slice(0, 10),
          sourceName: row.sourceName,
          sourceUrl: row.sourceUrl,
        }))}
      />

      <section className="rounded-xl border border-line bg-surface p-4 text-sm text-ink-soft">
        <h2 className="font-bold text-ink">Histori kurs penuh (5 tahun)</h2>
        <p className="mt-1">
          Backfill 5 tahun dijalankan dari CLI agar tidak menabrak batas waktu Server Action:
        </p>
        <code className="mt-2 block rounded-md bg-surface-muted px-3 py-2 font-mono text-xs text-ink">
          npm run econ:sync -- --years 5
        </code>
      </section>
    </div>
  );
}
