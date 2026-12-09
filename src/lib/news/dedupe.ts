import { createHash } from "node:crypto";
import type { NewsStoryCluster, NormalizedNewsItem } from "./types";

const STOPWORDS = new Set([
  // Indonesian function words and news boilerplate.
  "ada",
  "adalah",
  "agar",
  "akan",
  "antara",
  "apa",
  "apabila",
  "atas",
  "atau",
  "bagi",
  "bahwa",
  "baru",
  "bawah",
  "beberapa",
  "begitu",
  "belum",
  "bisa",
  "dalam",
  "dan",
  "dapat",
  "dari",
  "daripada",
  "demi",
  "dengan",
  "depan",
  "di",
  "dia",
  "dilakukan",
  "hingga",
  "ia",
  "ini",
  "itu",
  "jadi",
  "jika",
  "juga",
  "kalau",
  "karena",
  "ke",
  "kembali",
  "kepada",
  "kini",
  "kita",
  "lagi",
  "lain",
  "lebih",
  "maka",
  "masih",
  "mau",
  "melalui",
  "menjadi",
  "merupakan",
  "mereka",
  "mungkin",
  "namun",
  "oleh",
  "pada",
  "para",
  "paling",
  "per",
  "pun",
  "saat",
  "sama",
  "sampai",
  "sangat",
  "sebagai",
  "sebuah",
  "secara",
  "sedang",
  "sehingga",
  "sejak",
  "sekitar",
  "selama",
  "selain",
  "seperti",
  "setelah",
  "sebelum",
  "serta",
  "sesuai",
  "sudah",
  "supaya",
  "tapi",
  "telah",
  "tentang",
  "terhadap",
  "tetapi",
  "tidak",
  "untuk",
  "yaitu",
  "yang",
  // English function words.
  "a",
  "about",
  "after",
  "again",
  "against",
  "all",
  "also",
  "am",
  "an",
  "and",
  "any",
  "are",
  "as",
  "at",
  "be",
  "because",
  "been",
  "before",
  "being",
  "between",
  "both",
  "but",
  "by",
  "can",
  "could",
  "did",
  "do",
  "does",
  "during",
  "each",
  "few",
  "for",
  "from",
  "had",
  "has",
  "have",
  "he",
  "her",
  "here",
  "him",
  "his",
  "how",
  "i",
  "if",
  "in",
  "into",
  "is",
  "it",
  "its",
  "just",
  "may",
  "me",
  "might",
  "more",
  "most",
  "my",
  "no",
  "not",
  "now",
  "of",
  "on",
  "once",
  "only",
  "or",
  "other",
  "our",
  "out",
  "over",
  "same",
  "she",
  "should",
  "so",
  "some",
  "such",
  "than",
  "that",
  "the",
  "their",
  "them",
  "then",
  "there",
  "these",
  "they",
  "this",
  "those",
  "through",
  "to",
  "too",
  "under",
  "until",
  "up",
  "very",
  "was",
  "we",
  "were",
  "what",
  "when",
  "where",
  "which",
  "while",
  "who",
  "why",
  "will",
  "with",
  "would",
  "you",
  "your",
]);

const TRACKING_PARAM_PATTERN =
  /^(?:utm_|fbclid$|gclid$|yclid$|msclkid$|mc_cid$|mc_eid$|oc$|ref$|refsrc$|share$|campaign$)/i;

/**
 * Make URLs comparable across RSS variants: lowercase host, drop tracking
 * parameters and fragments, sort the remaining query, and trim a trailing
 * slash. Returns null for anything that is not an http(s) URL.
 */
export function canonicalizeUrl(raw: string): string | null {
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    url.hash = "";
    url.hostname = url.hostname.toLowerCase();
    if (
      (url.protocol === "http:" && url.port === "80") ||
      (url.protocol === "https:" && url.port === "443")
    ) {
      url.port = "";
    }

    const kept: Array<[string, string]> = [];
    for (const [key, value] of url.searchParams.entries()) {
      if (!TRACKING_PARAM_PATTERN.test(key)) kept.push([key, value]);
    }
    kept.sort(([a], [b]) => a.localeCompare(b));
    url.search = "";
    for (const [key, value] of kept) url.searchParams.append(key, value);

    if (url.pathname.length > 1 && url.pathname.endsWith("/")) {
      url.pathname = url.pathname.replace(/\/+$/, "");
    }
    return url.toString();
  } catch {
    return null;
  }
}

export function normalizeTitle(rawTitle: string): string {
  const withoutPrefix = rawTitle
    .replace(/^\s*[\[(](?:video|foto|infografik|live|breaking)[\])]\s*/i, "")
    .replace(/^\s*(?:video|foto|infografik|live|breaking)\s*[:\-]\s*/i, "")
    .replace(/https?:\/\/\S+/gi, " ");

  const tokenSource = withoutPrefix
    .toLowerCase()
    .replace(/&/g, " dan ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

  return tokenSource
    .split(" ")
    .filter((token) => token.length >= 2 && !STOPWORDS.has(token))
    .join(" ");
}

export function titleTokens(normalizedTitle: string): string[] {
  if (!normalizedTitle) return [];
  return [...new Set(normalizedTitle.split(" ").filter(Boolean))];
}

export function fingerprintTitle(normalizedTitle: string): string {
  return createHash("sha1").update(normalizedTitle).digest("hex");
}

export function jaccardSimilarity(a: readonly string[], b: readonly string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const setA = new Set(a);
  const setB = new Set(b);
  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) intersection += 1;
  }
  if (intersection === 0) return 0;
  return intersection / (setA.size + setB.size - intersection);
}

function sharedTokenCount(a: readonly string[], b: readonly string[]): number {
  const setA = new Set(a);
  const setB = new Set(b);
  let shared = 0;
  for (const token of setA) {
    if (setB.has(token)) shared += 1;
  }
  return shared;
}

interface WorkingCluster {
  items: NormalizedNewsItem[];
  latestPublishedAt: Date;
}

function pickPrimary(items: NormalizedNewsItem[]): NormalizedNewsItem {
  return [...items].sort((a, b) => {
    if (b.source.credibility !== a.source.credibility) {
      return b.source.credibility - a.source.credibility;
    }
    return a.publishedAt.getTime() - b.publishedAt.getTime();
  })[0];
}

function clusterKeyFor(items: NormalizedNewsItem[]): string {
  const fingerprints = items.map((item) => item.fingerprint).sort();
  return createHash("sha1").update(fingerprints.join("|")).digest("hex").slice(0, 24);
}

export interface ClusterOptions {
  minSimilarity?: number;
  windowHours?: number;
}

/**
 * Greedy cross-outlet clustering. Items are processed newest-first; each item
 * joins the most similar story from the last 48 hours when title-token Jaccard
 * is >= 0.6, otherwise it starts a new cluster. Exact normalised titles always
 * merge.
 */
export function clusterNewsItems(
  items: NormalizedNewsItem[],
  options: ClusterOptions = {},
): { clusters: NewsStoryCluster[]; mergedItems: number } {
  const minSimilarity = options.minSimilarity ?? 0.6;
  const windowMs = (options.windowHours ?? 48) * 60 * 60 * 1000;
  const sorted = [...items].sort(
    (a, b) => b.publishedAt.getTime() - a.publishedAt.getTime(),
  );

  const working: WorkingCluster[] = [];
  const exact = new Map<string, WorkingCluster>();

  for (const item of sorted) {
    const exactMatch = exact.get(item.fingerprint);
    if (exactMatch) {
      exactMatch.items.push(item);
      continue;
    }

    let bestCluster: WorkingCluster | null = null;
    let bestSimilarity = 0;
    const cutoff = item.publishedAt.getTime() - windowMs;

    for (const cluster of working) {
      if (cluster.latestPublishedAt.getTime() < cutoff) break;
      for (const member of cluster.items) {
        if (Math.abs(item.publishedAt.getTime() - member.publishedAt.getTime()) > windowMs) {
          continue;
        }
        const similarity =
          item.fingerprint === member.fingerprint
            ? 1
            : jaccardSimilarity(item.tokens, member.tokens);
        if (
          similarity >= minSimilarity &&
          (similarity === 1 ||
            Math.min(item.tokens.length, member.tokens.length) >= 3) &&
          sharedTokenCount(item.tokens, member.tokens) >= 2 &&
          similarity > bestSimilarity
        ) {
          bestSimilarity = similarity;
          bestCluster = cluster;
        }
      }
      if (bestSimilarity === 1) break;
    }

    if (bestCluster) {
      bestCluster.items.push(item);
      exact.set(item.fingerprint, bestCluster);
    } else {
      const cluster: WorkingCluster = { items: [item], latestPublishedAt: item.publishedAt };
      working.push(cluster);
      exact.set(item.fingerprint, cluster);
    }
  }

  const clusters: NewsStoryCluster[] = working.map(({ items: members }) => {
    const primary = pickPrimary(members);
    const publishedTimes = members.map((item) => item.publishedAt.getTime());
    const outlets = [...new Set(members.map((item) => item.outletName))];
    return {
      clusterKey: clusterKeyFor(members),
      items: members,
      primary,
      categorySlug: primary.categorySlug,
      earliestPublishedAt: new Date(Math.min(...publishedTimes)),
      latestPublishedAt: new Date(Math.max(...publishedTimes)),
      outlets,
    };
  });

  return { clusters, mergedItems: items.length - clusters.length };
}
