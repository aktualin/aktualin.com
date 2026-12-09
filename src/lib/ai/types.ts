// Shared, storage-agnostic shapes for the AI gateway. Prisma rows are mapped
// into these before they reach prompts or the admin UI.

export type ChatRole = "system" | "user" | "assistant";

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface PromptCandidate {
  title: string;
  summary?: string | null;
  editorialTitle?: string | null;
  categorySlug?: string | null;
  outletName?: string | null;
  publishedAt?: Date | string | null;
  url?: string | null;
  topics?: string[];
  /** Source language. The rewrite keeps this language (no wholesale translation). */
  language?: "id" | "en";
}

export interface PromptSource {
  outletName: string;
  title: string;
  url: string;
  excerpt?: string | null;
  publishedAt?: Date | string | null;
  isPrimary?: boolean;
}

export interface BuiltPrompt {
  system: string;
  user: string;
}

export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface RunChatResult {
  runId: string;
  providerId: string;
  model: string;
  text: string;
  usage: TokenUsage;
  costUsd: number;
  /** True when the provider response had no cost and we estimated it. */
  estimatedCost: boolean;
  latencyMs: number;
}
