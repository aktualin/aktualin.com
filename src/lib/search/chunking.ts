import { createHash } from "node:crypto";
import { markdownToPlainText } from "@/lib/markdown/plain-text";

export const EMBEDDING_MODEL = "Supabase/gte-small";
export const EMBEDDING_DIMENSIONS = 384;

export function normalizeSearchText(value: string): string {
  return value
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

export function contentHash(value: string): string {
  return createHash("sha256").update(normalizeSearchText(value), "utf8").digest("hex");
}

export interface SearchChunkInput {
  content: string;
  section: string | null;
}

export function chunkText(
  markdownOrText: string,
  targetChars = 1200,
  overlapChars = 150,
): SearchChunkInput[] {
  const text = normalizeSearchText(markdownToPlainText(markdownOrText));
  if (!text) return [];

  const paragraphs = text
    .split(/\n{2,}/)
    .map((paragraph) => normalizeSearchText(paragraph))
    .filter(Boolean);

  const chunks: SearchChunkInput[] = [];
  let buffer = "";
  let section: string | null = null;

  for (const paragraph of paragraphs) {
    const headingMatch = paragraph.match(/^(.{1,80})\n/);
    if (headingMatch) section = headingMatch[1];

    if (buffer && buffer.length + paragraph.length + 2 > targetChars) {
      const content = normalizeSearchText(buffer);
      if (content) chunks.push({ content, section });

      const overlap = content.slice(Math.max(0, content.length - overlapChars));
      buffer = `${overlap}\n\n${paragraph}`;
    } else {
      buffer = buffer ? `${buffer}\n\n${paragraph}` : paragraph;
    }
  }

  if (buffer.trim()) {
    chunks.push({ content: normalizeSearchText(buffer), section });
  }

  return chunks;
}
