"use client";

import { useActionState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { SafeProvider } from "@/lib/ai/provider";
import {
  activateProviderAction,
  checkBalanceAction,
  resumeBudgetRunAction,
  saveProviderAction,
  type AiActionState,
  type AiFormState,
} from "./actions";

const formInitial: AiFormState = { error: null, saved: false };
const actionInitial: AiActionState = { error: null, message: null };

function usd(value: number | null, digits = 4) {
  if (value === null) return "—";
  return `$${value.toFixed(digits)}`;
}

function ProviderFields({ provider }: { provider?: SafeProvider }) {
  const prefix = provider?.id ?? "new";

  return (
    <>
      {provider && <input type="hidden" name="id" value={provider.id} />}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={`${prefix}-label`}>Label</Label>
          <Input
            id={`${prefix}-label`}
            name="label"
            defaultValue={provider?.label ?? "OpenRouter"}
            required
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`${prefix}-model`}>Model</Label>
          <Input
            id={`${prefix}-model`}
            name="model"
            defaultValue={provider?.model ?? "openrouter/auto"}
            className="font-mono text-xs"
            required
          />
        </div>

        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor={`${prefix}-baseUrl`}>Base URL</Label>
          <Input
            id={`${prefix}-baseUrl`}
            name="baseUrl"
            type="url"
            defaultValue={provider?.baseUrl ?? "https://openrouter.ai/api/v1"}
            className="font-mono text-xs"
            required
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`${prefix}-fallback`}>Model cadangan (opsional)</Label>
          <Input
            id={`${prefix}-fallback`}
            name="fallbackModel"
            defaultValue={provider?.fallbackModel ?? ""}
            className="font-mono text-xs"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`${prefix}-budget`}>Budget (USD)</Label>
          <Input
            id={`${prefix}-budget`}
            name="budgetUsd"
            type="number"
            min={0}
            step="0.01"
            defaultValue={provider?.budgetUsd ?? 10}
            required
          />
        </div>

        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor={`${prefix}-key`}>Kunci API</Label>
          <Input
            id={`${prefix}-key`}
            name="apiKey"
            type="password"
            autoComplete="off"
            placeholder={
              provider
                ? `Kosongkan untuk mempertahankan kunci ••••${provider.keyHint}`
                : "Tempel kunci OpenRouter"
            }
          />
          <p className="text-xs text-ink-muted">
            Kunci disimpan terenkripsi AES-256-GCM. Hanya 4 karakter terakhir
            yang ditampilkan.
          </p>
        </div>
      </div>
    </>
  );
}

function SaveProviderForm({ provider }: { provider?: SafeProvider }) {
  const [state, formAction, pending] = useActionState(
    saveProviderAction,
    formInitial,
  );

  return (
    <form action={formAction} className="space-y-4">
      <ProviderFields provider={provider} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Menyimpan…" : provider ? "Simpan perubahan" : "Tambah provider"}
        </Button>
        {state.saved && !pending && (
          <span role="status" className="text-sm font-medium text-ink-soft">
            Tersimpan.
          </span>
        )}
        {state.error && (
          <span role="alert" className="text-sm font-medium text-brand">
            {state.error}
          </span>
        )}
      </div>
    </form>
  );
}

function CheckBalanceButton({ providerId }: { providerId: string }) {
  const [state, formAction, pending] = useActionState(
    checkBalanceAction,
    actionInitial,
  );

  return (
    <div className="flex flex-wrap items-center gap-2">
      <form action={formAction}>
        <input type="hidden" name="id" value={providerId} />
        <Button type="submit" variant="outline" size="sm" disabled={pending}>
          {pending ? "Memeriksa…" : "Cek saldo"}
        </Button>
      </form>
      {state.message && (
        <span role="status" className="text-xs text-ink-muted">
          {state.message}
        </span>
      )}
      {state.error && (
        <span role="alert" className="text-xs font-medium text-brand">
          {state.error}
        </span>
      )}
    </div>
  );
}

function ProviderCard({ provider }: { provider: SafeProvider }) {
  return (
    <section className="rounded-xl border border-line bg-surface p-5">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold tracking-tight">{provider.label}</h2>
            <Badge variant={provider.isActive ? "default" : "secondary"}>
              {provider.isActive ? "Aktif" : "Tidak aktif"}
            </Badge>
          </div>
          <p className="mt-1 font-mono text-xs text-ink-muted">
            {provider.baseUrl} · ••••{provider.keyHint}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <CheckBalanceButton providerId={provider.id} />
          {!provider.isActive && (
            <form action={activateProviderAction}>
              <input type="hidden" name="id" value={provider.id} />
              <Button type="submit" size="sm">
                Aktifkan
              </Button>
            </form>
          )}
        </div>
      </header>

      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-xs uppercase tracking-wide text-ink-muted">Budget</dt>
          <dd className="mt-0.5 font-semibold">{usd(provider.budgetUsd, 2)}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wide text-ink-muted">Terpakai</dt>
          <dd className="mt-0.5 font-semibold">{usd(provider.spentUsd)}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wide text-ink-muted">Sisa budget</dt>
          <dd className="mt-0.5 font-semibold">
            {usd(Math.max(0, provider.budgetUsd - provider.spentUsd))}
          </dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wide text-ink-muted">
            Saldo OpenRouter
          </dt>
          <dd className="mt-0.5 font-semibold">
            {provider.lastBalanceUsd === null
              ? "Belum dicek"
              : usd(provider.lastBalanceUsd)}
          </dd>
        </div>
      </dl>

      <div className="mt-5 border-t border-line pt-5">
        <SaveProviderForm provider={provider} />
      </div>
    </section>
  );
}

export function ResumeBudgetRunButton({ runId }: { runId: string }) {
  const [state, formAction, pending] = useActionState(
    resumeBudgetRunAction,
    actionInitial,
  );

  return (
    <div className="flex flex-col items-end gap-1">
      <form action={formAction}>
        <input type="hidden" name="id" value={runId} />
        <Button type="submit" variant="outline" size="sm" disabled={pending}>
          {pending ? "Melanjutkan…" : "Resume"}
        </Button>
      </form>
      {state.message && (
        <span role="status" className="text-xs text-ink-muted">
          {state.message}
        </span>
      )}
      {state.error && (
        <span role="alert" className="text-xs font-medium text-brand">
          {state.error}
        </span>
      )}
    </div>
  );
}

export function AiSettings({ providers }: { providers: SafeProvider[] }) {
  return (
    <div className="space-y-4">
      {providers.length === 0 && (
        <p className="rounded-xl border border-dashed border-line-strong px-4 py-6 text-center text-sm text-ink-muted">
          Belum ada provider. Tambahkan kunci di bawah; provider pertama langsung
          diaktifkan.
        </p>
      )}

      {providers.map((provider) => (
        <ProviderCard key={provider.id} provider={provider} />
      ))}

      <details className="rounded-xl border border-line bg-surface p-5">
        <summary className="cursor-pointer text-sm font-semibold">
          Tambah provider
        </summary>
        <div className="mt-5 border-t border-line pt-5">
          <SaveProviderForm />
        </div>
      </details>
    </div>
  );
}
