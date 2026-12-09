"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { saveScrapeSourceAction, deleteScrapeSourceAction, toggleScrapeSourceAction, runScrapeNowAction, seedDefaultSourcesAction, type ScrapeFormState } from "./actions";

type Source = {
  id: string; name: string; kind: "PAGE" | "SERPAPI"; target: string; categorySlug: string;
  linkSelector: string | null; contentSelector: string | null; maxItems: number;
  allowFullText: boolean; isActive: boolean; lastRunAt: string | null; lastError: string | null;
};

const initial: ScrapeFormState = { error: null };

function SubmitButton({ label, pendingLabel }: { label: string; pendingLabel: string }) {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending} className="rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{pending ? pendingLabel : label}</button>;
}

function SmallButton({ label, pendingLabel, tone = "default" }: { label: string; pendingLabel: string; tone?: "default" | "danger" | "ghost" }) {
  const { pending } = useFormStatus();
  const cls = tone === "danger" ? "text-red-700 hover:underline" : tone === "ghost" ? "text-ink-soft hover:underline" : "text-brand hover:underline";
  return <button type="submit" disabled={pending} className={`text-xs font-semibold disabled:opacity-60 ${cls}`}>{pending ? pendingLabel : label}</button>;
}

export function ScrapeClient({ sources, categories }: { sources: Source[]; categories: Array<{ slug: string; name: string }> }) {
  const [saveState, saveAction] = useActionState(saveScrapeSourceAction, initial);
  const [runState, runAction] = useActionState(async (_: ScrapeFormState, fd: FormData) => runScrapeNowAction(fd), initial);
  const [seedState, seedAction] = useActionState(async (_: ScrapeFormState) => seedDefaultSourcesAction(), initial);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap gap-2 items-center">
        <form action={runAction}>
          <input type="hidden" name="dryRun" value="0" />
          <SubmitButton label="Jalankan scrape sekarang" pendingLabel="Menjalankan..." />
        </form>
        <form action={runAction}>
          <input type="hidden" name="dryRun" value="1" />
          <SmallButton label="Dry-run (test)" pendingLabel="Menjalankan..." />
        </form>
        <form action={seedAction}>
          <SmallButton label="+ Tambah sumber contoh SerpAPI" pendingLabel="Menambah..." />
        </form>
        {runState.error && <p className="text-sm text-red-700">{runState.error}</p>}
        {runState.ok && runState.message && <p className="text-sm text-emerald-700">{runState.message}</p>}
        {seedState.message && <p className="text-sm text-emerald-700">{seedState.message}</p>}
      </div>

      <div className="rounded-xl border border-line bg-surface p-5">
        <h2 className="text-base font-bold text-ink">Tambah sumber</h2>
        <p className="mt-1 text-xs text-ink-muted">PAGE = scrape halaman/daftar link. SERPAPI = cari berita lewat SerpAPI (Google News). Default aman: kutipan + link sumber (bukan full text).</p>
        <form action={saveAction} className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs font-semibold text-ink-soft">Nama
            <input name="name" required className="w-full rounded-md border border-line bg-white px-3 py-2 text-sm font-normal" placeholder="Contoh: SerpAPI viral Indonesia" />
          </label>
          <label className="space-y-1 text-xs font-semibold text-ink-soft">Jenis
            <select name="kind" className="w-full rounded-md border border-line bg-white px-3 py-2 text-sm font-normal">
              <option value="SERPAPI">SERPAPI (query Google News)</option>
              <option value="PAGE">PAGE (URL halaman/listing)</option>
            </select>
          </label>
          <label className="space-y-1 text-xs font-semibold text-ink-soft sm:col-span-2">Target (URL atau query)
            <input name="target" required className="w-full rounded-md border border-line bg-white px-3 py-2 text-sm font-normal" placeholder="berita viral hari ini Indonesia  ATAU  https://contoh.com/tag/viral" />
          </label>
          <label className="space-y-1 text-xs font-semibold text-ink-soft">Kategori
            <select name="categorySlug" className="w-full rounded-md border border-line bg-white px-3 py-2 text-sm font-normal">
              {categories.map((c) => <option key={c.slug} value={c.slug}>{c.name} ({c.slug})</option>)}
            </select>
          </label>
          <label className="space-y-1 text-xs font-semibold text-ink-soft">Maks item per run
            <input name="maxItems" type="number" min={1} max={20} defaultValue={5} className="w-full rounded-md border border-line bg-white px-3 py-2 text-sm font-normal" />
          </label>
          <label className="space-y-1 text-xs font-semibold text-ink-soft">Selector link (PAGE, opsional)
            <input name="linkSelector" className="w-full rounded-md border border-line bg-white px-3 py-2 text-sm font-normal" placeholder="article a, .post-title a" />
          </label>
          <label className="space-y-1 text-xs font-semibold text-ink-soft">Selector konten (PAGE, opsional)
            <input name="contentSelector" className="w-full rounded-md border border-line bg-white px-3 py-2 text-sm font-normal" placeholder="article .content" />
          </label>
          <label className="flex items-center gap-2 text-sm text-ink-soft"><input type="checkbox" name="isActive" defaultChecked /> Aktif</label>
          <label className="flex items-center gap-2 text-sm text-ink-soft"><input type="checkbox" name="allowFullText" /> Full text (risiko hak cipta). Default: kutipan+link.</label>
          <div className="sm:col-span-2 flex items-center gap-3">
            <SubmitButton label="Simpan sumber" pendingLabel="Menyimpan..." />
            {saveState.error && <p className="text-sm text-red-700">{saveState.error}</p>}
            {saveState.ok && saveState.message && <p className="text-sm text-emerald-700">{saveState.message}</p>}
          </div>
        </form>
      </div>

      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="min-w-full text-sm">
          <thead className="bg-surface-muted text-left text-xs uppercase tracking-wide text-ink-muted">
            <tr>
              <th className="px-3 py-2">Sumber</th>
              <th className="px-3 py-2">Target</th>
              <th className="px-3 py-2">Kategori</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Run terakhir</th>
              <th className="px-3 py-2">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {sources.map((s) => (
              <tr key={s.id} className="border-t border-line align-top">
                <td className="px-3 py-3">
                  <div className="font-semibold text-ink">{s.name}</div>
                  <div className="text-xs text-ink-muted">{s.kind} · maks {s.maxItems} · {s.allowFullText ? "full text" : "kutipan+link"}</div>
                </td>
                <td className="px-3 py-3 text-xs text-ink-soft break-all max-w-xs">{s.target}</td>
                <td className="px-3 py-3 text-xs">{s.categorySlug}</td>
                <td className="px-3 py-3">
                  <span className={`rounded px-2 py-0.5 text-[10px] font-bold ${s.isActive ? "bg-emerald-100 text-emerald-900" : "bg-surface-muted text-ink-muted"}`}>{s.isActive ? "AKTIF" : "NONAKTIF"}</span>
                  {s.lastError && <div className="mt-1 text-[10px] text-red-700 max-w-[200px]">{s.lastError.slice(0, 120)}</div>}
                </td>
                <td className="px-3 py-3 text-xs text-ink-muted">{s.lastRunAt ? new Date(s.lastRunAt).toLocaleString("id-ID") : "-"}</td>
                <td className="px-3 py-3">
                  <div className="flex flex-wrap gap-2">
                    <form action={runAction}><input type="hidden" name="sourceId" value={s.id} /><input type="hidden" name="dryRun" value="0" /><SmallButton label="Run" pendingLabel="..." /></form>
                    <form action={runAction}><input type="hidden" name="sourceId" value={s.id} /><input type="hidden" name="dryRun" value="1" /><SmallButton label="Test" pendingLabel="..." tone="ghost" /></form>
                    <form action={toggleScrapeSourceAction}><input type="hidden" name="id" value={s.id} /><SmallButton label={s.isActive ? "Nonaktifkan" : "Aktifkan"} pendingLabel="..." tone="ghost" /></form>
                    <form action={deleteScrapeSourceAction}><input type="hidden" name="id" value={s.id} /><SmallButton label="Hapus" pendingLabel="..." tone="danger" /></form>
                  </div>
                </td>
              </tr>
            ))}
            {sources.length === 0 && (
              <tr><td colSpan={6} className="px-3 py-8 text-center text-sm text-ink-muted">Belum ada sumber. Klik "Tambah sumber contoh SerpAPI".</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
