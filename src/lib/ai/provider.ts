import { prisma } from "@/lib/prisma";
import type { AiProvider } from "@/generated/prisma/client";
import { decryptSecret, encryptSecret, secretHint } from "./crypto";

// One provider is active at a time. The first request creates it from the
// environment (OpenRouter by default) so a fresh install can run a check
// without visiting the admin form first.

export const DEFAULT_PROVIDER_LABEL = "OpenRouter";
const DEFAULT_BASE_URL = "https://openrouter.ai/api/v1";
const DEFAULT_MODEL = "openrouter/auto";
const DEFAULT_BUDGET_USD = 10;

/** Provider row plus the decrypted key, only for in-process calls. */
export interface ProviderWithSecret {
  provider: AiProvider;
  apiKey: string;
}

export interface ProviderDraft {
  label: string;
  baseUrl: string;
  model: string;
  fallbackModel?: string | null;
  apiKey?: string | null;
  budgetUsd: number;
}

export interface SafeProvider {
  id: string;
  label: string;
  baseUrl: string;
  model: string;
  fallbackModel: string | null;
  keyHint: string;
  budgetUsd: number;
  spentUsd: number;
  isActive: boolean;
  lastBalanceUsd: number | null;
  lastCheckedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface BalanceResult {
  /** null means the key has no explicit limit (unlimited / prepaid balance). */
  remainingUsd: number | null;
  limitUsd: number | null;
  usageUsd: number | null;
  checkedAt: Date;
}

export function toSafeProvider(provider: AiProvider): SafeProvider {
  return {
    id: provider.id,
    label: provider.label,
    baseUrl: provider.baseUrl,
    model: provider.model,
    fallbackModel: provider.fallbackModel,
    keyHint: provider.keyHint,
    budgetUsd: provider.budgetUsd,
    spentUsd: provider.spentUsd,
    isActive: provider.isActive,
    lastBalanceUsd: provider.lastBalanceUsd,
    lastCheckedAt: provider.lastCheckedAt,
    createdAt: provider.createdAt,
    updatedAt: provider.updatedAt,
  };
}

function requireEnvKey(): string {
  const key = process.env.LLM_API_KEY?.trim();
  if (!key) {
    throw new Error(
      "LLM_API_KEY belum diatur. Isi kunci OpenRouter di environment atau simpan lewat /admin/ai.",
    );
  }
  return key;
}

async function createFromEnv(): Promise<AiProvider> {
  const apiKey = requireEnvKey();
  const baseUrl = process.env.LLM_BASE_URL?.trim() || DEFAULT_BASE_URL;
  const model = process.env.LLM_MODEL?.trim() || DEFAULT_MODEL;

  return prisma.aiProvider.create({
    data: {
      label: DEFAULT_PROVIDER_LABEL,
      baseUrl,
      model,
      apiKeyCipher: encryptSecret(apiKey),
      keyHint: secretHint(apiKey),
      budgetUsd: DEFAULT_BUDGET_USD,
      isActive: true,
    },
  });
}

/**
 * Return the active provider, creating or re-activating one when the table has
 * nothing usable yet. Never returns the decrypted key.
 */
export async function ensureActiveProvider(): Promise<AiProvider> {
  const active = await prisma.aiProvider.findFirst({
    where: { isActive: true },
    orderBy: { updatedAt: "desc" },
  });
  if (active) return active;

  const existing = await prisma.aiProvider.findFirst({
    orderBy: { createdAt: "asc" },
  });
  if (existing) {
    return prisma.aiProvider.update({
      where: { id: existing.id },
      data: { isActive: true },
    });
  }

  return createFromEnv();
}

/** Provider row with its decrypted key, ready for the OpenAI client. */
export async function resolveProviderSecret(
  providerId?: string,
): Promise<ProviderWithSecret> {
  const provider = providerId
    ? await prisma.aiProvider.findUnique({ where: { id: providerId } })
    : await ensureActiveProvider();

  if (!provider) throw new Error("Provider AI tidak ditemukan.");
  if (!provider.isActive && !providerId) {
    throw new Error("Tidak ada provider AI yang aktif.");
  }

  return { provider, apiKey: decryptSecret(provider.apiKeyCipher) };
}

export async function listProviders(): Promise<SafeProvider[]> {
  const rows = await prisma.aiProvider.findMany({
    orderBy: [{ isActive: "desc" }, { updatedAt: "desc" }],
  });
  return rows.map(toSafeProvider);
}

export async function getProviderById(id: string): Promise<AiProvider | null> {
  return prisma.aiProvider.findUnique({ where: { id } });
}

export async function createProvider(draft: ProviderDraft): Promise<AiProvider> {
  const apiKey = draft.apiKey?.trim();
  if (!apiKey) throw new Error("Kunci API wajib diisi untuk provider baru.");

  const [, created] = await prisma.$transaction([
    prisma.aiProvider.updateMany({
      where: { isActive: true },
      data: { isActive: false },
    }),
    prisma.aiProvider.create({
      data: {
        label: draft.label,
        baseUrl: draft.baseUrl,
        model: draft.model,
        fallbackModel: draft.fallbackModel?.trim() || null,
        apiKeyCipher: encryptSecret(apiKey),
        keyHint: secretHint(apiKey),
        budgetUsd: draft.budgetUsd,
        isActive: true,
      },
    }),
  ]);

  return created;
}

export async function updateProvider(
  id: string,
  draft: ProviderDraft,
): Promise<AiProvider> {
  const existing = await prisma.aiProvider.findUnique({ where: { id } });
  if (!existing) throw new Error("Provider AI tidak ditemukan.");

  const newKey = draft.apiKey?.trim();

  return prisma.aiProvider.update({
    where: { id },
    data: {
      label: draft.label,
      baseUrl: draft.baseUrl,
      model: draft.model,
      fallbackModel: draft.fallbackModel?.trim() || null,
      budgetUsd: draft.budgetUsd,
      ...(newKey
        ? { apiKeyCipher: encryptSecret(newKey), keyHint: secretHint(newKey) }
        : {}),
    },
  });
}

/** Make exactly one provider active. */
export async function activateProvider(id: string): Promise<AiProvider> {
  const existing = await prisma.aiProvider.findUnique({ where: { id } });
  if (!existing) throw new Error("Provider AI tidak ditemukan.");

  const [, updated] = await prisma.$transaction([
    prisma.aiProvider.updateMany({
      where: { isActive: true, id: { not: id } },
      data: { isActive: false },
    }),
    prisma.aiProvider.update({ where: { id }, data: { isActive: true } }),
  ]);

  return updated;
}

function keyEndpoint(baseUrl: string): string {
  let origin = "https://openrouter.ai";
  try {
    origin = new URL(baseUrl).origin;
  } catch {
    // Keep the OpenRouter default when the configured URL is malformed.
  }
  return `${origin}/api/v1/key`;
}

export function isOpenRouterProvider(baseUrl: string): boolean {
  try {
    return new URL(baseUrl).hostname.endsWith("openrouter.ai");
  } catch {
    return false;
  }
}

/**
 * Read the key's credit state from OpenRouter and persist it on the provider.
 * `limit_remaining` is null for an unlimited key, which we surface as null.
 */
export async function checkProviderBalance(
  providerId: string,
): Promise<BalanceResult> {
  const provider = await prisma.aiProvider.findUnique({
    where: { id: providerId },
  });
  if (!provider) throw new Error("Provider AI tidak ditemukan.");
  if (!isOpenRouterProvider(provider.baseUrl)) {
    throw new Error("Cek saldo otomatis hanya tersedia untuk OpenRouter.");
  }

  const apiKey = decryptSecret(provider.apiKeyCipher);
  const response = await fetch(keyEndpoint(provider.baseUrl), {
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: "application/json",
    },
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Cek saldo gagal (HTTP ${response.status}).`);
  }

  const payload = (await response.json()) as {
    data?: {
      limit?: number | null;
      limit_remaining?: number | null;
      usage?: number | null;
    };
  };
  const data = payload.data ?? {};

  const limitUsd = typeof data.limit === "number" ? data.limit : null;
  const remainingUsd =
    typeof data.limit_remaining === "number" ? data.limit_remaining : null;
  const usageUsd = typeof data.usage === "number" ? data.usage : null;
  const checkedAt = new Date();

  await prisma.aiProvider.update({
    where: { id: provider.id },
    data: { lastBalanceUsd: remainingUsd, lastCheckedAt: checkedAt },
  });

  return { remainingUsd, limitUsd, usageUsd, checkedAt };
}
