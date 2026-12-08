import { EMBEDDING_DIMENSIONS, EMBEDDING_MODEL } from "./chunking";

type FeatureExtractor = (
  text: string | string[],
  options: { pooling: "mean"; normalize: true },
) => Promise<{
  data?: ArrayLike<number>;
  dims?: number[];
  tolist?: () => number[][] | number[];
}>;

const embeddingCache = new Map<string, number[]>();
let extractorPromise: Promise<FeatureExtractor> | null = null;

async function getExtractor(): Promise<FeatureExtractor> {
  if (!extractorPromise) {
    extractorPromise = (async () => {
      const { pipeline } = await import("@huggingface/transformers");
      return (await pipeline("feature-extraction", EMBEDDING_MODEL, {
        dtype: "fp32",
      })) as unknown as FeatureExtractor;
    })();
  }
  return extractorPromise;
}

function extractRows(output: Awaited<ReturnType<FeatureExtractor>>): number[][] {
  if (typeof output.tolist === "function") {
    const rows = output.tolist();
    if (Array.isArray(rows) && Array.isArray(rows[0])) {
      return rows as number[][];
    }
    if (Array.isArray(rows)) return [rows as number[]];
  }

  if (output.data) {
    return [Array.from(output.data)];
  }

  throw new Error("Transformers.js returned an embedding without usable output data.");
}

function validateEmbedding(values: number[]): number[] {
  if (values.length !== EMBEDDING_DIMENSIONS) {
    throw new Error(
      `Expected ${EMBEDDING_DIMENSIONS} embedding values, received ${values.length}.`,
    );
  }
  if (!values.every((value) => Number.isFinite(value))) {
    throw new Error("Embedding contains a non-finite value.");
  }
  return values;
}

export async function generateEmbedding(text: string): Promise<number[]> {
  const cacheKey = text.trim();
  const cached = embeddingCache.get(cacheKey);
  if (cached) return cached;

  const extractor = await getExtractor();
  const output = await extractor(text, { pooling: "mean", normalize: true });
  const [embedding] = extractRows(output);
  if (!embedding) throw new Error("Transformers.js returned no embedding.");

  const validated = validateEmbedding(embedding);
  if (embeddingCache.size >= 500) {
    const oldest = embeddingCache.keys().next().value;
    if (typeof oldest === "string") embeddingCache.delete(oldest);
  }
  embeddingCache.set(cacheKey, validated);
  return validated;
}

export async function generateEmbeddings(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];

  const missing: string[] = [];
  const positions = new Map<number, number[]>();

  texts.forEach((text, index) => {
    const cached = embeddingCache.get(text.trim());
    if (cached) positions.set(index, cached);
    else missing.push(text);
  });

  if (missing.length > 0) {
    const extractor = await getExtractor();
    const output = await extractor(missing, { pooling: "mean", normalize: true });
    const rows = extractRows(output);
    let missingIndex = 0;

    texts.forEach((text, index) => {
      if (positions.has(index)) return;
      const embedding = validateEmbedding(rows[missingIndex] ?? []);
      positions.set(index, embedding);
      missingIndex += 1;

      if (embeddingCache.size >= 500) {
        const oldest = embeddingCache.keys().next().value;
        if (typeof oldest === "string") embeddingCache.delete(oldest);
      }
      embeddingCache.set(text.trim(), embedding);
    });
  }

  return texts.map((_, index) => {
    const embedding = positions.get(index);
    if (!embedding) throw new Error("Missing embedding result.");
    return embedding;
  });
}
