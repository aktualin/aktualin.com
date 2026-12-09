import { connection } from "next/server";

// The AI screen reads live provider state and the latest runs, so it renders
// per request like the rest of the admin panel.
export const instant = false;

import { requireRole } from "@/lib/auth/dal";
import { ensureActiveProvider, listProviders } from "@/lib/ai/provider";
import { getRecentRuns } from "@/lib/ai/usage";
import { formatDateTime } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import type { AiRunStatus } from "@/generated/prisma/enums";
import { AdminHeader } from "../components/admin-shell";
import { AiSettings, ResumeBudgetRunButton } from "./ai-settings";

const RUN_STATUS: Record<
  AiRunStatus,
  { label: string; variant: "default" | "secondary" | "outline" | "destructive" }
> = {
  RUNNING: { label: "Berjalan", variant: "secondary" },
  PAUSED_BUDGET: { label: "Dijeda — budget", variant: "outline" },
  COMPLETED: { label: "Selesai", variant: "default" },
  FAILED: { label: "Gagal", variant: "destructive" },
};

function usd(value: number | null, digits = 4) {
  if (value === null) return "—";
  return `$${value.toFixed(digits)}`;
}

export default async function AdminAiPage() {
  await connection();
  await requireRole("ADMIN");

  let setupError: string | null = null;
  try {
    await ensureActiveProvider();
  } catch (error) {
    setupError =
      error instanceof Error
        ? error.message
        : "Provider AI belum bisa disiapkan dari environment.";
  }

  const [providers, runs] = await Promise.all([
    listProviders(),
    getRecentRuns(6),
  ]);
  const active = providers.find((provider) => provider.isActive) ?? null;
  const spentTotal = providers.reduce((total, provider) => total + provider.spentUsd, 0);

  return (
    <div className="space-y-6">
      <AdminHeader
        title="AI"
        description="Gateway LLM untuk penulisan dan verifikasi. Semua panggilan dicatat, dibatasi budget, dan bisa dijeda saat saldo habis."
      />

      {setupError && (
        <p
          role="alert"
          className="rounded-xl border border-brand/30 bg-brand/5 px-4 py-3 text-sm text-brand"
        >
          {setupError}
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-line bg-surface px-4 py-3">
          <p className="text-xs uppercase tracking-wide text-ink-muted">Provider aktif</p>
          <p className="mt-1 font-semibold">{active?.label ?? "Belum ada"}</p>
          <p className="mt-0.5 truncate font-mono text-xs text-ink-muted">
            {active?.model ?? "—"}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-surface px-4 py-3">
          <p className="text-xs uppercase tracking-wide text-ink-muted">Budget</p>
          <p className="mt-1 font-semibold">{usd(active?.budgetUsd ?? null, 2)}</p>
          <p className="mt-0.5 text-xs text-ink-muted">
            Terpakai {usd(spentTotal)}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-surface px-4 py-3">
          <p className="text-xs uppercase tracking-wide text-ink-muted">
            Saldo OpenRouter
          </p>
          <p className="mt-1 font-semibold">{usd(active?.lastBalanceUsd ?? null)}</p>
          <p className="mt-0.5 text-xs text-ink-muted">
            {active?.lastCheckedAt
              ? `Dicek ${formatDateTime(active.lastCheckedAt.toISOString())}`
              : "Belum pernah dicek"}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-surface px-4 py-3">
          <p className="text-xs uppercase tracking-wide text-ink-muted">Kunci</p>
          <p className="mt-1 font-mono font-semibold">
            {active ? `••••${active.keyHint}` : "—"}
          </p>
          <p className="mt-0.5 text-xs text-ink-muted">AES-256-GCM</p>
        </div>
      </div>

      <AiSettings providers={providers} />

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold tracking-tight">Run terakhir</h2>
            <p className="mt-1 text-sm text-ink-muted">
              Run berstatus dijeda bisa dilanjutkan tanpa mengulang item yang
              sudah selesai.
            </p>
          </div>
        </div>

        {runs.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line-strong px-4 py-6 text-center text-sm text-ink-muted">
            Belum ada run. Jalankan pemeriksaan dengan{" "}
            <code className="font-mono text-xs">npx tsx scripts/ai/check.ts</code>.
          </p>
        ) : (
          <div className="divide-y divide-line rounded-xl border border-line bg-surface">
            {runs.map((run) => {
              const status = RUN_STATUS[run.status];
              return (
                <article
                  key={run.id}
                  className="flex flex-wrap items-start gap-3 px-4 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{run.kind}</span>
                      <Badge variant={status.variant}>{status.label}</Badge>
                    </div>
                    <p className="mt-1 font-mono text-xs text-ink-muted">
                      {run.provider?.label ? `${run.provider.label} · ` : ""}
                      {run.model} · {formatDateTime(run.startedAt.toISOString())}
                    </p>
                    <p className="mt-1 text-xs text-ink-muted">
                      {run.promptTokens} prompt + {run.completionTokens} output token
                      · biaya {usd(run.costUsd, 6)}
                      {run.totalItems > 0
                        ? ` · ${run.completedItems}/${run.totalItems} item`
                        : ""}
                    </p>
                    {run.error && (
                      <p className="mt-1 text-xs text-ink-soft">{run.error}</p>
                    )}
                  </div>

                  {run.status === "PAUSED_BUDGET" && (
                    <ResumeBudgetRunButton runId={run.id} />
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
