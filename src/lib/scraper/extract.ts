import "server-only";
import { Readability } from "@mozilla/readability";
import { JSDOM } from "jsdom";
import * as cheerio from "cheerio";
import TurndownService from "turndown";
import { normalizeUrl, isLikelyArticleUrl } from "@/lib/serpapi";

const UA = "Mozilla/5.0 (compatible; AktualinBot/1.0; +https://www.aktualin.com)";

export interface ExtractedArticle {
  url: string;
  title: string;
  excerpt: string;
  markdown: string;
  text: string;
  imageUrl: string | null;
  siteName: string | null;
  publishedAt: Date | null;
}

function turndown(): TurndownService {
  const td = new TurndownService({ headingStyle: "atx", bulletListMarker: "-", codeBlockStyle: "fenced" });
  td.remove(["script", "style", "noscript", "iframe", "form", "nav", "aside", "footer", "header"]);
  // drop images to avoid hotlinking broken/blocked hosts in markdown body;
  // cover is handled separately via og:image.
  td.addRule("dropImg", { filter: "img", replacement: () => "" });
  return td;
}

export async function fetchHtml(url: string, timeoutMs = 15000): Promise<string> {
  const res = await fetch(url, {
    headers: {
      "user-agent": UA,
      accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "accept-language": "id-ID,id;q=0.9,en;q=0.5",
    },
    signal: AbortSignal.timeout(timeoutMs),
    redirect: "follow",
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} saat membuka ${url}`);
  const ct = res.headers.get("content-type") || "";
  if (ct && !ct.includes("text/html") && !ct.includes("xhtml")) {
    throw new Error(`Bukan HTML (${ct})`);
  }
  return await res.text();
}

function abs(base: string, maybe: string | undefined | null): string | null {
  if (!maybe) return null;
  try {
    return new URL(maybe, base).toString();
  } catch {
    return null;
  }
}

function meta(doc: Document, names: string[]): string | null {
  for (const name of names) {
    const el = doc.querySelector(
      `meta[property="${name}"], meta[name="${name}"], meta[itemprop="${name}"]`,
    );
    const content = el?.getAttribute("content")?.trim();
    if (content) return content;
  }
  return null;
}

function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  // sanity
  const year = d.getUTCFullYear();
  if (year < 2005 || year > 2100) return null;
  return d;
}

export function extractArticleFromHtml(html: string, pageUrl: string): ExtractedArticle {
  const dom = new JSDOM(html, { url: pageUrl });
  const doc = dom.window.document;

  const ogTitle = meta(doc, ["og:title", "twitter:title"]);
  const ogDesc = meta(doc, ["og:description", "twitter:description", "description"]);
  const ogImage = meta(doc, ["og:image", "twitter:image", "twitter:image:src"]);
  const siteName = meta(doc, ["og:site_name", "application-name"]);
  const published = parseDate(meta(doc, ["article:published_time", "pubdate", "publishdate", "date", "parsely-pub-date"]));

  const reader = new Readability(doc.cloneNode(true) as Document);
  const parsed = reader.parse();

  const title = (parsed?.title || ogTitle || doc.querySelector("h1")?.textContent || doc.title || "Tanpa judul")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 180);

  const contentHtml = parsed?.content || "";
  const mdRaw = contentHtml ? turndown().turndown(contentHtml) : "";
  const markdown = mdRaw.replace(/\n{3,}/g, "\n\n").trim();
  const text = (parsed?.textContent || "")
    .replace(/\s+/g, " ")
    .trim();
  const excerpt = (parsed?.excerpt || ogDesc || text.slice(0, 220))
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 280);

  return {
    url: normalizeUrl(pageUrl) || pageUrl,
    title,
    excerpt,
    markdown,
    text,
    imageUrl: abs(pageUrl, ogImage),
    siteName: siteName?.replace(/\s+/g, " ").trim() || hostName(pageUrl),
    publishedAt: published,
  };
}

export function hostName(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "sumber";
  }
}

export function extractLinksFromListing(html: string, pageUrl: string, selector?: string | null, limit = 20): string[] {
  const $ = cheerio.load(html);
  const baseHost = hostName(pageUrl);
  const candidates: string[] = [];

  const pick = selector && selector.trim() ? $(selector.trim()) : $("a[href]");
  pick.each((_, el) => {
    const href = $(el).attr("href");
    if (!href) return;
    const absUrl = abs(pageUrl, href);
    if (!absUrl) return;
    const norm = normalizeUrl(absUrl);
    if (!norm) return;
    if (!isLikelyArticleUrl(norm)) return;
    // prefer same-host links for listing pages
    if (hostName(norm) !== baseHost && selector && selector.trim()) {
      // explicit selector can point off-host, allow
    } else if (hostName(norm) !== baseHost && (!selector || !selector.trim())) {
      return;
    }
    candidates.push(norm);
  });

  // de-dupe, preserve order
  const seen = new Set<string>();
  const out: string[] = [];
  for (const u of candidates) {
    if (seen.has(u)) continue;
    seen.add(u);
    out.push(u);
    if (out.length >= limit) break;
  }
  return out;
}

export function buildExcerptMarkdown(extracted: ExtractedArticle, maxChars = 900): string {
  // take first meaningful paragraphs
  const paras = extracted.markdown
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter((p) => p.length >= 40 && !/^#{1,6}\s/i.test(p));
  let out = "";
  for (const p of paras) {
    if (out.length + p.length > maxChars && out.length > 200) break;
    out += (out ? "\n\n" : "") + p;
  }
  if (!out) out = extracted.excerpt || extracted.text.slice(0, maxChars);
  out = out.slice(0, maxChars).trim();
  const sourceLabel = extracted.siteName || hostName(extracted.url);
  return `${out}\n\n---\n\n*Sumber: [${sourceLabel}](${extracted.url})*`;
}

export function buildFullMarkdown(extracted: ExtractedArticle, maxChars = 12000): string {
  let body = extracted.markdown.trim() || extracted.text.slice(0, maxChars);
  if (body.length > maxChars) body = body.slice(0, maxChars).trimEnd() + "…";
  const sourceLabel = extracted.siteName || hostName(extracted.url);
  return `${body}\n\n---\n\n*Sumber: [${sourceLabel}](${extracted.url})*`;
}
