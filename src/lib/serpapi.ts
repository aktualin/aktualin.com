import "server-only";

export interface SerpNewsItem {
  title: string;
  link: string;
  source?: string;
  date?: string;
  snippet?: string;
  thumbnail?: string;
  position?: number;
}

export interface SerpApiSearchOptions {
  query: string;
  location?: string;
  num?: number;
  /** google (default, with tbm=nws) or google_news */
  engine?: "google" | "google_news";
}

function env(name: string): string | undefined {
  const v = process.env[name]?.trim();
  return v || undefined;
}

function parseEndpoint(): { base: URL; defaultParams: Record<string, string> } {
  const raw = env("SERPAPI_ENDPOINT") || "https://serpapi.com/search.json";
  const url = new URL(raw);
  const defaultParams: Record<string, string> = {};
  url.searchParams.forEach((v, k) => {
    defaultParams[k] = v;
    url.searchParams.delete(k);
  });
  // normalize to .json endpoint
  if (!url.pathname.endsWith(".json")) {
    url.pathname = "/search.json";
  }
  return { base: url, defaultParams };
}

async function fetchJson(url: URL): Promise<unknown> {
  const timeout = Number(env("SERPAPI_TIMEOUT") || 10000);
  const maxRetries = Math.max(0, Number(env("SERPAPI_MAX_RETRIES") || 2));
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      const res = await fetch(url.toString(), {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(Number.isFinite(timeout) ? timeout : 10000),
        cache: "no-store",
      });
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new Error(`SerpAPI HTTP ${res.status}: ${text.slice(0, 200)}`);
      }
      return await res.json();
    } catch (err) {
      lastErr = err;
      if (attempt < maxRetries) await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

function asItems(value: unknown): SerpNewsItem[] {
  if (!Array.isArray(value)) return [];
  const out: SerpNewsItem[] = [];
  for (const row of value) {
    if (!row || typeof row !== "object") continue;
    const r = row as Record<string, unknown>;
    const link = typeof r.link === "string" ? r.link : null;
    const title = typeof r.title === "string" ? r.title : null;
    if (!link || !title) continue;
    // skip google internal links
    if (link.includes("google.com/search?")) continue;
    out.push({
      title: title.trim(),
      link: link.trim(),
      source: typeof r.source === "string" ? r.source : (typeof (r.source as any)?.name === "string" ? (r.source as any).name : undefined),
      date: typeof r.date === "string" ? r.date : undefined,
      snippet: typeof r.snippet === "string" ? r.snippet : undefined,
      thumbnail: typeof r.thumbnail === "string" ? r.thumbnail : undefined,
      position: typeof r.position === "number" ? r.position : undefined,
    });
  }
  return out;
}

export async function searchSerpApiNews(opts: SerpApiSearchOptions): Promise<SerpNewsItem[]> {
  const key = env("SERPAPI_KEY");
  if (!key) throw new Error("SERPAPI_KEY belum diatur.");

  const { base, defaultParams } = parseEndpoint();
  const params = new URLSearchParams(defaultParams);
  params.set("api_key", key);
  params.set("q", opts.query);
  params.set("engine", opts.engine ?? defaultParams.engine ?? "google");
  // for google engine, request news tab
  if ((params.get("engine") || "google") === "google") {
    if (!params.has("tbm")) params.set("tbm", "nws");
  }
  params.set("gl", params.get("gl") || "id");
  params.set("hl", params.get("hl") || "id");
  params.set("google_domain", params.get("google_domain") || "google.co.id");
  const location = opts.location ?? env("SERPAPI_LOCATION")?.split(",")[0]?.trim() ?? "Indonesia";
  if (location) params.set("location", location);
  if (opts.num) params.set("num", String(opts.num));

  const url = new URL(base.toString());
  params.forEach((v, k) => url.searchParams.set(k, v));

  const json = (await fetchJson(url)) as Record<string, unknown>;

  // Collect from most useful buckets.
  const buckets: SerpNewsItem[] = [];
  // google_news engine
  buckets.push(...asItems(json.news_results));
  // google engine news tab / general
  buckets.push(...asItems(json.top_stories));
  // some responses put stories under organic with link
  const organic = asItems(json.organic_results).filter((i) => isLikelyArticleUrl(i.link));
  buckets.push(...organic);

  // de-dupe by link
  const seen = new Set<string>();
  const out: SerpNewsItem[] = [];
  for (const item of buckets) {
    const norm = normalizeUrl(item.link);
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    out.push({ ...item, link: norm });
  }
  return out;
}

export function normalizeUrl(raw: string): string | null {
  try {
    const u = new URL(raw);
    if (!/^https?:$/.test(u.protocol)) return null;
    // strip tracking params
    ["utm_source","utm_medium","utm_campaign","utm_term","utm_content","gclid","fbclid","igshid"].forEach((p) => u.searchParams.delete(p));
    u.hash = "";
    return u.toString();
  } catch {
    return null;
  }
}

export function isLikelyArticleUrl(url: string): boolean {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase();
    if (host.includes("google.") || host.includes("youtube.com") || host.includes("facebook.com") || host.includes("twitter.com") || host.includes("x.com")) return false;
    // has a path with some depth
    const segs = u.pathname.split("/").filter(Boolean);
    return segs.length >= 1 && u.pathname.length > 8;
  } catch {
    return false;
  }
}
