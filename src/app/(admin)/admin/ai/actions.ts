"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth/dal";
import {
  activateProvider,
  checkProviderBalance,
  createProvider,
  updateProvider,
} from "@/lib/ai/provider";
import { resumeRun } from "@/lib/ai/usage";

const providerSchema = z.object({
  id: z.string().trim().optional(),
  label: z.string().trim().min(2, "Label minimal 2 karakter.").max(80),
  baseUrl: z.string().trim().url("Base URL harus berupa URL lengkap."),
  model: z.string().trim().min(1, "Model wajib diisi.").max(160),
  fallbackModel: z.string().trim().max(160).optional(),
  apiKey: z.string().trim().optional(),
  budgetUsd: z.coerce
    .number()
    .min(0, "Budget tidak boleh negatif.")
    .max(10_000, "Budget terlalu besar."),
});

export interface AiFormState {
  error: string | null;
  saved: boolean;
}

export interface AiActionState {
  error: string | null;
  message: string | null;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return "Terjadi kesalahan. Coba lagi.";
}

function isUniqueViolation(error: unknown): boolean {
  if (typeof error === "object" && error !== null && "code" in error) {
    if ((error as { code?: unknown }).code === "P2002") return true;
  }
  return errorMessage(error).includes("Unique constraint");
}

export async function saveProviderAction(
  _previous: AiFormState,
  formData: FormData,
): Promise<AiFormState> {
  await requireRole("ADMIN");

  const rawBudget = String(formData.get("budgetUsd") ?? "").replace(",", ".");
  const parsed = providerSchema.safeParse({
    id: formData.get("id")?.toString().trim() || undefined,
    label: formData.get("label"),
    baseUrl: formData.get("baseUrl"),
    model: formData.get("model"),
    fallbackModel: formData.get("fallbackModel")?.toString().trim() || undefined,
    apiKey: formData.get("apiKey")?.toString().trim() || undefined,
    budgetUsd: rawBudget,
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Data provider tidak valid.",
      saved: false,
    };
  }

  const input = parsed.data;

  if (!input.id && !input.apiKey) {
    return { error: "Kunci API wajib diisi untuk provider baru.", saved: false };
  }

  try {
    if (input.id) {
      await updateProvider(input.id, {
        label: input.label,
        baseUrl: input.baseUrl,
        model: input.model,
        fallbackModel: input.fallbackModel ?? null,
        apiKey: input.apiKey ?? null,
        budgetUsd: input.budgetUsd,
      });
    } else {
      await createProvider({
        label: input.label,
        baseUrl: input.baseUrl,
        model: input.model,
        fallbackModel: input.fallbackModel ?? null,
        apiKey: input.apiKey ?? null,
        budgetUsd: input.budgetUsd,
      });
    }
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { error: "Label itu sudah dipakai provider lain.", saved: false };
    }
    return { error: errorMessage(error), saved: false };
  }

  revalidatePath("/admin/ai");
  return { error: null, saved: true };
}

export async function activateProviderAction(formData: FormData) {
  await requireRole("ADMIN");
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  await activateProvider(id);
  revalidatePath("/admin/ai");
}

export async function checkBalanceAction(
  _previous: AiActionState,
  formData: FormData,
): Promise<AiActionState> {
  await requireRole("ADMIN");
  const id = String(formData.get("id") ?? "");
  if (!id) return { error: "Provider tidak ditemukan.", message: null };

  try {
    const balance = await checkProviderBalance(id);
    revalidatePath("/admin/ai");
    return {
      error: null,
      message:
        balance.remainingUsd === null
          ? "Kunci tanpa batas kredit; saldo tidak dilaporkan OpenRouter."
          : `Saldo terbaru: $${balance.remainingUsd.toFixed(4)}.`,
    };
  } catch (error) {
    return { error: errorMessage(error), message: null };
  }
}

export async function resumeBudgetRunAction(
  _previous: AiActionState,
  formData: FormData,
): Promise<AiActionState> {
  await requireRole("ADMIN");
  const id = String(formData.get("id") ?? "");

  const run = await resumeRun(id);
  if (!run) {
    return { error: "Run tidak ditemukan atau tidak sedang dijeda.", message: null };
  }

  revalidatePath("/admin/ai");
  return { error: null, message: "Run dilanjutkan. Item yang sudah selesai tidak diulang." };
}
