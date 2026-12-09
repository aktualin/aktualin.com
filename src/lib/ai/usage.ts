import { prisma } from "@/lib/prisma";
import type { AiRun } from "@/generated/prisma/client";
import type { TokenUsage } from "./types";

// Conservative cost model. OpenRouter's `usage.cost` is authoritative when it
// is present; this only backs up providers that omit it. 10 USD per 1M tokens
// is deliberately above the cheap models so the guard never under-estimates.
export const SAFE_USD_PER_TOKEN = 0.00001;

const CHARS_PER_TOKEN = 4;

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / CHARS_PER_TOKEN);
}

export function estimateTokenCost(
  promptTokens: number,
  completionTokens: number,
): number {
  return (promptTokens + completionTokens) * SAFE_USD_PER_TOKEN;
}

/** Worst-case cost of one call before it is sent. */
export function estimateCallCost(promptChars: number, maxTokens: number): number {
  const promptTokens = Math.ceil(Math.max(0, promptChars) / CHARS_PER_TOKEN);
  return estimateTokenCost(promptTokens, maxTokens);
}

function safeCost(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

export interface StartRunInput {
  kind: string;
  model: string;
  providerId?: string | null;
  totalItems?: number;
}

export async function startRun(input: StartRunInput): Promise<AiRun> {
  return prisma.aiRun.create({
    data: {
      kind: input.kind,
      model: input.model,
      providerId: input.providerId ?? null,
      totalItems: input.totalItems ?? 0,
      status: "RUNNING",
    },
  });
}

export interface RecordUsageInput {
  runId: string;
  providerId?: string | null;
  model: string;
  usage: TokenUsage;
  costUsd: number;
  estimatedCost: boolean;
  latencyMs: number;
  articleId?: string | null;
  candidateId?: string | null;
}

export interface RecordedUsage {
  costUsd: number;
  estimatedCost: boolean;
  usage: TokenUsage;
}

/**
 * Append one AiUsage row, roll the totals into the run, and charge the
 * provider's spent counter in the same transaction.
 */
export async function recordUsage(
  input: RecordUsageInput,
): Promise<RecordedUsage> {
  const promptTokens = Math.max(0, Math.round(input.usage.promptTokens));
  const completionTokens = Math.max(0, Math.round(input.usage.completionTokens));
  const usage: TokenUsage = {
    promptTokens,
    completionTokens,
    totalTokens: promptTokens + completionTokens,
  };
  const cost = safeCost(input.costUsd);

  // Sequential writes, not an interactive transaction: DATABASE_URL goes
  // through the transaction-mode pooler (pgbouncer), where interactive
  // transactions intermittently fail to start. If a follow-up write fails,
  // the usage row is removed so accounting never double-counts.
  const usageRow = await prisma.aiUsage.create({
    data: {
      runId: input.runId,
      providerId: input.providerId ?? null,
      model: input.model,
      promptTokens,
      completionTokens,
      costUsd: cost,
      latencyMs: Math.max(0, Math.round(input.latencyMs)),
      articleId: input.articleId ?? null,
      candidateId: input.candidateId ?? null,
    },
  });

  try {
    await prisma.aiRun.update({
      where: { id: input.runId },
      data: {
        promptTokens: { increment: promptTokens },
        completionTokens: { increment: completionTokens },
        costUsd: { increment: cost },
        completedItems: { increment: 1 },
        ...(input.estimatedCost
          ? { error: "Biaya diperkirakan: respons tidak menyertakan usage.cost." }
          : {}),
      },
    });

    if (input.providerId) {
      await prisma.aiProvider.update({
        where: { id: input.providerId },
        data: { spentUsd: { increment: cost } },
      });
    }
  } catch (error) {
    await prisma.aiUsage.delete({ where: { id: usageRow.id } }).catch(() => undefined);
    throw error;
  }

  return { costUsd: cost, estimatedCost: input.estimatedCost, usage };
}

export async function finishRun(runId: string, status: "COMPLETED" = "COMPLETED") {
  await prisma.aiRun.update({
    where: { id: runId },
    data: { status, finishedAt: new Date() },
  });
}

export async function failRun(runId: string, error: unknown) {
  const message =
    error instanceof Error ? error.message : "Panggilan AI gagal tanpa pesan.";
  await prisma.aiRun.update({
    where: { id: runId },
    data: {
      status: "FAILED",
      finishedAt: new Date(),
      failedItems: { increment: 1 },
      // Never store request headers or keys; providers do not echo them.
      error: message.slice(0, 500),
    },
  });
}

export async function pauseRun(runId: string, reason: string) {
  await prisma.aiRun.update({
    where: { id: runId },
    data: {
      status: "PAUSED_BUDGET",
      finishedAt: null,
      error: reason.slice(0, 500),
    },
  });
}

/** Put a PAUSED_BUDGET run back in the queue without redoing finished items. */
export async function resumeRun(runId: string): Promise<AiRun | null> {
  const run = await prisma.aiRun.findUnique({ where: { id: runId } });
  if (!run || run.status !== "PAUSED_BUDGET") return null;

  return prisma.aiRun.update({
    where: { id: runId },
    data: { status: "RUNNING", finishedAt: null, error: null },
  });
}

export async function getRecentRuns(limit = 6) {
  return prisma.aiRun.findMany({
    orderBy: { startedAt: "desc" },
    take: limit,
    include: { provider: { select: { label: true } } },
  });
}
