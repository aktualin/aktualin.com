"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  deleteIndicatorAction,
  refreshExchangeRatesAction,
  upsertIndicatorAction,
  type EkonomiActionResult,
} from "./actions";

interface IndicatorView {
  id: string;
  key: string;
  label: string;
  value: number;
  unit: string;
  period: string | null;
  asOf: string;
  sourceName: string;
  sourceUrl: string | null;
}

const inputClass = "h-9 w-full rounded-md border border-line bg-surface px-3 text-sm";
const fieldClass = "space-y-1";

export function EkonomiAdminForms({ indicators }: { indicators: IndicatorView[] }) {
  const router = useRouter();
  const [indicatorState, indicatorAction, indicatorPending] = useActionState<
    EkonomiActionResult | null,
    FormData
  >(upsertIndicatorAction, null);
  const [refreshPending, startRefresh] = useTransition();
  const [refreshMessage, setRefreshMessage] = useState<EkonomiActionResult | null>(null);

  function refreshRates() {
    startRefresh(async () => {
      const result = await refreshExchangeRatesAction();
      setRefreshMessage(result);
      router.refresh();
    });
  }

  function remove(id: string) {
    startRefresh(async () => {
      await deleteIndicatorAction(id);
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-line bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-ink">Kurs USD/IDR</h2>
            <p className="text-sm text-ink-muted">
              Sinkronkan 1 tahun terakhir dari Frankfurter + open.er-api (jenis pasar, bukan JISDOR).
            </p>
          </div>
          <Button type="button" onClick={refreshRates} disabled={refreshPending}>
            <RefreshCw className={`size-4 ${refreshPending ? "animate-spin" : ""}`} />
            {refreshPending ? "Menyinkronkan…" : "Sinkronkan kurs"}
          </Button>
        </div>
        {refreshMessage && (
          <p role={refreshMessage.ok ? "status" : "alert"} className="mt-3 text-sm text-ink-soft">
            {refreshMessage.message}
          </p>
        )}
      </section>

      <section className="rounded-xl border border-line bg-surface p-4">
        <h2 className="font-bold text-ink">Input indikator resmi</h2>
        <p className="text-sm text-ink-muted">
          Inflasi, BI Rate, cadangan devisa, PDB, IHSG, emas, minyak — selalu dengan tanggal dan URL sumber.
        </p>
        <form action={indicatorAction} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className={fieldClass}>
            <Label htmlFor="eco-key">Kunci seri</Label>
            <Input id="eco-key" name="key" required placeholder="inflasi_yoy" className={inputClass} />
          </div>
          <div className={fieldClass}>
            <Label htmlFor="eco-label">Label</Label>
            <Input id="eco-label" name="label" required placeholder="Inflasi tahunan (year-on-year)" className={inputClass} />
          </div>
          <div className={fieldClass}>
            <Label htmlFor="eco-value">Nilai</Label>
            <Input id="eco-value" name="value" required inputMode="decimal" placeholder="2,85" className={inputClass} />
          </div>
          <div className={fieldClass}>
            <Label htmlFor="eco-unit">Satuan</Label>
            <Input id="eco-unit" name="unit" placeholder="%" className={inputClass} />
          </div>
          <div className={fieldClass}>
            <Label htmlFor="eco-period">Periode</Label>
            <Input id="eco-period" name="period" placeholder="Mei 2026" className={inputClass} />
          </div>
          <div className={fieldClass}>
            <Label htmlFor="eco-asof">Tanggal data</Label>
            <Input id="eco-asof" name="asOf" type="date" required className={inputClass} />
          </div>
          <div className={fieldClass}>
            <Label htmlFor="eco-source">Sumber</Label>
            <Input id="eco-source" name="sourceName" required placeholder="Badan Pusat Statistik" className={inputClass} />
          </div>
          <div className={fieldClass}>
            <Label htmlFor="eco-sourceurl">URL sumber</Label>
            <Input id="eco-sourceurl" name="sourceUrl" type="url" placeholder="https://…" className={inputClass} />
          </div>
          <div className={fieldClass}>
            <Label htmlFor="eco-notes">Catatan</Label>
            <Input id="eco-notes" name="notes" className={inputClass} />
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <Button type="submit" disabled={indicatorPending}>
              {indicatorPending ? "Menyimpan…" : "Simpan indikator"}
            </Button>
            {indicatorState && (
              <span role={indicatorState.ok ? "status" : "alert"} className="ml-3 text-sm text-ink-soft">
                {indicatorState.message}
              </span>
            )}
          </div>
        </form>
      </section>

      <section className="overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead>
            <tr className="border-b border-line text-xs uppercase tracking-wide text-ink-muted">
              <th className="px-4 py-3">Indikator</th>
              <th className="px-4 py-3">Nilai</th>
              <th className="px-4 py-3">Tanggal</th>
              <th className="px-4 py-3">Sumber</th>
              <th className="px-4 py-3"><span className="sr-only">Aksi</span></th>
            </tr>
          </thead>
          <tbody>
            {indicators.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-ink-muted">
                  Belum ada indikator manual. Kartu dashboard menampilkan “data belum tersedia” untuk seri yang kosong — tidak ada angka karangan.
                </td>
              </tr>
            )}
            {indicators.map((row) => (
              <tr key={row.id} className="border-b border-line last:border-0">
                <td className="px-4 py-3">
                  <p className="font-semibold text-ink">{row.label}</p>
                  <p className="text-xs text-ink-muted">
                    {row.key}
                    {row.period ? ` · ${row.period}` : ""}
                  </p>
                </td>
                <td className="whitespace-nowrap px-4 py-3 font-semibold text-ink">
                  {row.value.toLocaleString("id-ID")} <span className="font-normal text-ink-muted">{row.unit}</span>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-ink-soft">{row.asOf}</td>
                <td className="px-4 py-3 text-ink-soft">
                  {row.sourceUrl ? (
                    <a href={row.sourceUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand hover:underline">
                      {row.sourceName}
                    </a>
                  ) : (
                    row.sourceName
                  )}
                </td>
                <td className="px-4 py-3">
                  <Button type="button" size="sm" variant="ghost" onClick={() => remove(row.id)} aria-label={`Hapus ${row.label}`}>
                    <Trash2 className="size-4" />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
