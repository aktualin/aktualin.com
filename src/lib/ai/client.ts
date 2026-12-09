import OpenAI from "openai";
import type { ChatCompletionCreateParamsNonStreaming } from "openai/resources/chat/completions";
import type { AiProvider } from "@/generated/prisma/client";
import { checkProviderBalance, isOpenRouterProvider, resolveProviderSecret } from "./provider";
import {
  estimateCallCost,
  estimateTokenCost,
  estimateTokens,
  failRun,
  finishRun,
  pauseRun,
  recordUsage,
  startRun,
} from "./usage";
import type { ChatMessage, RunChatResult } from "./types";

export const MAX_TOKENS_LIMIT = 4096;
const DEFAULT_MAX_TOKENS = 1024;
const DEFAULT_TEMPERATURE = 0.4;

/** Thrown before a request when either the local budget or OpenRouter is dry. */
export class BudgetExhaustedError extends Error {
  readonly runId: string;

  constructor(message: string, runId: string) {
    super(message);
    this.name = "BudgetExhaustedError";
    this.runId = runId;
  }
}

export interface RunChatInput {
  kind: string;
  messages: ChatMessage[];
  /** Diagnostic/fallback override; defaults to the provider's configured model. */
  model?: string;
  maxTokens?: number;
  temperature?: number;
  providerId?: string;
  articleId?: string;
  candidateId?: string;
  totalItems?: number;
}

function clampMaxTokens(value: number | undefined): number {
  if (!value || !Number.isFinite(value)) return DEFAULT_MAX_TOKENS;
  return Math.min(MAX_TOKENS_LIMIT, Math.max(1, Math.round(value)));
}

function clampTemperature(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) return DEFAULT_TEMPERATURE;
  return Math.min(2, Math.max(0, value));
}

function usd(value: number): string {
  return `$${value.toFixed(4)}`;
}

/**
 * Fail-closed pre-flight: local spent/budget first, then the live OpenRouter
 * key balance. Both paths leave the run parked in PAUSED_BUDGET so an editor
 * can top up and resume instead of losing the work item.
 */
function isFreeModel(model: string): boolean {
  const normalized = model.trim().toLowerCase();
  return normalized === "openrouter/free" || normalized.endsWith(":free");
}

async function assertBudget(
  provider: AiProvider,
  promptChars: number,
  maxTokens: number,
  runId: string,
  model: string,
): Promise<number> {
  // Free routes never draw on the paid balance, so a $0 OpenRouter account
  // must not park them in PAUSED_BUDGET (Fase 5 connectivity check proved
  // openrouter/free works with zero credit). Paid models keep the full guard.
  const freeRoute = isFreeModel(model);
  const estimated = estimateCallCost(promptChars, maxTokens);

  if (provider.budgetUsd > 0 && provider.spentUsd + estimated >= provider.budgetUsd) {
    const reason = `Budget habis: terpakai ${usd(provider.spentUsd)} + estimasi ${usd(
      estimated,
    )} melewati batas ${usd(provider.budgetUsd)}.`;
    await pauseRun(runId, reason);
    throw new BudgetExhaustedError(reason, runId);
  }

  let balance;
  if (isOpenRouterProvider(provider.baseUrl)) {
    try {
      balance = await checkProviderBalance(provider.id);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Saldo OpenRouter tidak bisa diperiksa.";
      throw new Error(`Panggilan dibatalkan: ${message}`);
    }
  }

  if (
    !freeRoute &&
    balance &&
    balance.remainingUsd !== null &&
    balance.remainingUsd <= 0
  ) {
    const reason = `Saldo OpenRouter habis (sisa ${usd(
      balance.remainingUsd,
    )}). Isi ulang lalu lanjutkan run.`;
    await pauseRun(runId, reason);
    throw new BudgetExhaustedError(reason, runId);
  }

  if (
    !freeRoute &&
    balance &&
    balance.remainingUsd !== null &&
    balance.remainingUsd < estimated
  ) {
    const reason = `Saldo OpenRouter ${usd(
      balance.remainingUsd,
    )} di bawah estimasi biaya ${usd(estimated)}.`;
    await pauseRun(runId, reason);
    throw new BudgetExhaustedError(reason, runId);
  }

  return estimated;
}

/**
 * One non-streaming chat completion with budget enforcement and usage logging.
 * The caller receives the text; every outcome is left in AiRun/AiUsage.
 */
export async function runChat(input: RunChatInput): Promise<RunChatResult> {
  const { provider, apiKey } = await resolveProviderSecret(input.providerId);
  const model = input.model?.trim() || provider.model;
  const maxTokens = clampMaxTokens(input.maxTokens);
  const temperature = clampTemperature(input.temperature);
  const promptChars = input.messages.reduce(
    (total, message) => total + message.content.length,
    0,
  );

  const run = await startRun({
    kind: input.kind,
    model,
    providerId: provider.id,
    totalItems: input.totalItems ?? 1,
  });

  try {
    await assertBudget(provider, promptChars, maxTokens, run.id, model);

    const client = new OpenAI({
      baseURL: provider.baseUrl,
      apiKey,
      // Reasoning models (e.g. SOCA qwen3.8-27b) regularly need >2 minutes
      // for a full article prompt; the previous 60s timeout aborted those
      // runs mid-generation. 5 minutes covers observed p95 latency.
      timeout: 900_000,
      maxRetries: 3,
    });

    const startedAt = Date.now();
    // The openrouter/free router tends to land on a reasoning model whose
    // chain-of-thought can consume the entire completion budget, leaving
    // content empty. Asking for low reasoning effort keeps some budget for
    // the actual answer; paid models are untouched.
    const completionParams = {
      model,
      messages: input.messages,
      max_tokens: maxTokens,
      temperature,
      stream: false,
      ...(model.trim().toLowerCase() === "openrouter/free"
        ? { reasoning: { effort: "low" } }
        : {}),
    } as unknown as ChatCompletionCreateParamsNonStreaming;
    const completion = await client.chat.completions.create(completionParams);
    const latencyMs = Date.now() - startedAt;

    const text = completion.choices[0]?.message?.content?.trim() ?? "";

    const rawUsage = completion.usage as
      | { prompt_tokens?: number; completion_tokens?: number; cost?: number }
      | undefined;
    const promptTokens =
      typeof rawUsage?.prompt_tokens === "number"
        ? rawUsage.prompt_tokens
        : estimateTokens(input.messages.map((m) => m.content).join("\n"));
    const completionTokens =
      typeof rawUsage?.completion_tokens === "number"
        ? rawUsage.completion_tokens
        : estimateTokens(text);

    const providerCost = rawUsage?.cost;
    const estimatedCost = typeof providerCost !== "number";
    const costUsd =
      typeof providerCost === "number"
        ? providerCost
        : estimateTokenCost(promptTokens, completionTokens);

    const recorded = await recordUsage({
      runId: run.id,
      providerId: provider.id,
      model,
      usage: {
        promptTokens,
        completionTokens,
        totalTokens: promptTokens + completionTokens,
      },
      costUsd,
      estimatedCost,
      latencyMs,
      articleId: input.articleId ?? null,
      candidateId: input.candidateId ?? null,
    });

    await finishRun(run.id, "COMPLETED");

    return {
      runId: run.id,
      providerId: provider.id,
      model,
      text,
      usage: recorded.usage,
      costUsd: recorded.costUsd,
      estimatedCost: recorded.estimatedCost,
      latencyMs,
    };
  } catch (error) {
    if (error instanceof BudgetExhaustedError) throw error;

    // OpenRouter reports an empty paid balance as HTTP 402. Treat it as the
    // budget case so an editor can top up and resume instead of losing the run.
    const status =
      typeof error === "object" && error !== null && "status" in error
        ? (error as { status?: unknown }).status
        : undefined;
    if (status === 402) {
      const detail = error instanceof Error ? error.message : "kredit habis";
      const reason = `Kredit provider habis (HTTP 402): ${detail}`;
      await pauseRun(run.id, reason);
      throw new BudgetExhaustedError(reason, run.id);
    }

    await failRun(run.id, error);
    throw error;
  }
}
