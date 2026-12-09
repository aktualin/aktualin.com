import { XMLParser } from "fast-xml-parser";
import type { NewsSourceConfig, RawFeedItem } from "./types";

const USER_AGENT =
  "Mozilla/5.0 (compatible; AktualinBot/1.0; +https://aktualin.com/bot) AppleWebKit/537.36";

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  trimValues: true,
  parseTagValue: false,
  parseAttributeValue: false,
  allowBooleanAttributes: true,
  processEntities: true,
});

type XmlObject = Record<string, unknown>;

export interface FeedFetchOutcome {
  items: RawFeedItem[];
  error?: string;
  durationMs: number;
}

function isRecord(value: unknown): value is XmlObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asArray(value: unknown): unknown[] {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

function firstRecord(value: unknown): XmlObject | null {
  for (const entry of asArray(value)) {
    if (isRecord(entry)) return entry;
  }
  return null;
}

/** Pull text out of the string / #text / CDATA shapes fast-xml-parser emits. */
function textOf(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return value.map(textOf).filter(Boolean).join(" ");
  if (isRecord(value)) {
    for (const key of ["#text", "#cdata", "@_href", "@_url"]) {
      const text = value[key];
      if (typeof text === "string" && text.trim()) return text;
    }
  }
  return "";
}

function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) =>
      String.fromCodePoint(Number.parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number.parseInt(dec, 10)))
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
}

export function stripHtml(html: string): string {
  const withoutBlocks = html
    .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, " ");
  return decodeHtmlEntities(withoutBlocks.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function extractLink(item: XmlObject): string {
  for (const candidate of asArray(item.link)) {
    if (typeof candidate === "string") {
      const value = candidate.trim();
      if (value) return value;
      continue;
    }
    if (!isRecord(candidate)) continue;
    const rel = textOf(candidate["@_rel"]).toLowerCase();
    if (rel && rel !== "alternate") continue;
    const href = textOf(candidate["@_href"]) || textOf(candidate["#text"]);
    if (href) return href;
  }

  // Some RSS variants only expose a URL through <guid isPermaLink="true">.
  for (const guid of asArray(item.guid)) {
    const value = typeof guid === "string" ? guid : textOf(guid);
    if (/^https?:\/\//i.test(value)) return value;
  }

  for (const candidate of asArray(item.id)) {
    const value = typeof candidate === "string" ? candidate : textOf(candidate);
    if (/^https?:\/\//i.test(value)) return value;
  }
  return "";
}

const DATE_KEYS = [
  "pubDate",
  "published",
  "updated",
  "dc:date",
  "date",
  "created",
  "modified",
  "issued",
] as const;

function parseDateValue(raw: string): Date | null {
  const cleaned = raw
    .trim()
    .replace(/\bWIB\b/gi, "+0700")
    .replace(/\bWITA\b/gi, "+0800")
    .replace(/\bWIT\b/gi, "+0900");
  const date = new Date(cleaned);
  return Number.isNaN(date.getTime()) ? null : date;
}

function extractDate(item: XmlObject): Date | null {
  for (const key of DATE_KEYS) {
    const raw = textOf(item[key]);
    if (!raw) continue;
    const parsed = parseDateValue(raw);
    if (parsed) return parsed;
  }
  return null;
}

function looksLikeImage(url: string, type = "", medium = ""): boolean {
  const lowerType = type.toLowerCase();
  const lowerMedium = medium.toLowerCase();
  if (lowerType.startsWith("image/")) return true;
  if (lowerMedium === "image" || lowerMedium === "photo") return true;
  if (/^data:/i.test(url)) return false;
  return /\.(?:jpe?g|png|webp|gif|avif|bmp)(?:[?#]|$)/i.test(url);
}

function imageFromNode(node: unknown): string | null {
  for (const entry of asArray(node)) {
    if (typeof entry === "string") {
      const url = entry.trim();
      if (url && looksLikeImage(url)) return url;
      continue;
    }
    if (!isRecord(entry)) continue;

    const url =
      textOf(entry["@_url"]) ||
      textOf(entry["@_href"]) ||
      textOf(entry.url) ||
      textOf(entry.href) ||
      textOf(entry["#text"]);
    const type = textOf(entry["@_type"]);
    const medium = textOf(entry["@_medium"]);
    if (url && looksLikeImage(url, type, medium)) return url;

    // media:group wraps media:content in a few CMSs.
    for (const nestedKey of ["media:content", "media:thumbnail", "url", "image"]) {
      const nested = imageFromNode(entry[nestedKey]);
      if (nested) return nested;
    }
  }
  return null;
}

function imageFromHtml(html: string, baseUrl?: string): string | null {
  const img = /<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/i.exec(html);
  if (img?.[1]) return resolveUrl(img[1], baseUrl);

  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const property = /(?:property|name)\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1]?.toLowerCase();
    const content = /content\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1];
    if (
      content &&
      (property === "og:image" || property === "og:image:url" || property === "twitter:image")
    ) {
      return resolveUrl(content, baseUrl);
    }
  }
  return null;
}

function resolveUrl(value: string, baseUrl?: string): string | null {
  const decoded = decodeHtmlEntities(value.trim());
  if (!decoded || /^data:/i.test(decoded)) return null;
  try {
    return baseUrl ? new URL(decoded, baseUrl).toString() : new URL(decoded).toString();
  } catch {
    return decoded.startsWith("http") ? decoded : null;
  }
}

function extractImage(item: XmlObject, link: string): string | null {
  for (const key of [
    "media:content",
    "media:thumbnail",
    "enclosure",
    "itunes:image",
    "ht:picture",
    "image",
    "media:group",
  ]) {
    const found = imageFromNode(item[key]);
    if (found) return resolveUrl(found, link);
  }

  for (const key of ["content:encoded", "description", "summary", "content"]) {
    const html = textOf(item[key]);
    if (!html) continue;
    const found = imageFromHtml(html, link);
    if (found) return found;
  }
  return null;
}

function extractSummary(item: XmlObject): string {
  for (const key of ["description", "summary", "content:encoded", "content", "subtitle"]) {
    const raw = textOf(item[key]);
    if (!raw) continue;
    const text = stripHtml(raw);
    if (text) return text.slice(0, 600);
  }
  return "";
}

function extractSourceName(item: XmlObject): string | null {
  for (const key of ["source", "dc:source"]) {
    const raw = textOf(item[key]);
    if (raw.trim()) return stripHtml(raw).slice(0, 80);
  }
  return null;
}

function stripOutletSuffix(title: string, sourceName: string | null): string {
  if (!sourceName) return title;
  const suffix = ` - ${sourceName}`;
  if (title.toLowerCase().endsWith(suffix.toLowerCase())) {
    return title.slice(0, title.length - suffix.length).trim();
  }
  return title;
}

export function extractOgImage(html: string, baseUrl: string): string | null {
  return imageFromHtml(html.slice(0, 600_000), baseUrl);
}

export function parseFeedXml(xml: string, source: NewsSourceConfig): RawFeedItem[] {
  let document: unknown;
  try {
    document = parser.parse(xml);
  } catch (error) {
    throw new Error(
      `XML tidak valid: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (!isRecord(document)) throw new Error("Dokumen XML kosong");

  const rss = firstRecord(document.rss);
  const rdf = firstRecord(document["rdf:RDF"]) ?? firstRecord(document.RDF);
  const atom = firstRecord(document.feed);
  const nodes = [
    ...asArray(rss?.channel ? firstRecord(rss.channel)?.item : undefined),
    ...(rdf ? asArray(rdf.item) : []),
    ...asArray(atom?.entry),
  ];

  if (nodes.length === 0) throw new Error("Feed tidak memuat item RSS/Atom");

  const items: RawFeedItem[] = [];
  for (const node of nodes) {
    if (!isRecord(node)) continue;
    const link = extractLink(node);
    const sourceName = extractSourceName(node);
    const title = stripOutletSuffix(stripHtml(textOf(node.title)).trim(), sourceName);
    if (!link || !title) continue;

    const date = extractDate(node);
    items.push({
      title,
      link,
      publishedAt: date,
      summary: extractSummary(node),
      imageUrl: extractImage(node, link),
      sourceName,
    });
  }
  return items;
}

export async function fetchFeed(
  source: NewsSourceConfig,
  timeoutMs = 15_000,
): Promise<FeedFetchOutcome> {
  const startedAt = Date.now();
  try {
    const response = await fetch(source.rssUrl, {
      redirect: "follow",
      headers: {
        "user-agent": USER_AGENT,
        accept: "application/rss+xml, application/atom+xml, application/xml, text/xml, */*",
        "accept-language": source.language === "id" ? "id,en;q=0.8" : "en;q=0.9,id;q=0.5",
      },
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!response.ok) {
      return {
        items: [],
        error: `HTTP ${response.status} ${response.statusText}`.trim(),
        durationMs: Date.now() - startedAt,
      };
    }

    const body = await response.text();
    if (body.trim().length < 100) {
      return { items: [], error: "Respons feed kosong", durationMs: Date.now() - startedAt };
    }

    const items = parseFeedXml(body, source);
    return { items, durationMs: Date.now() - startedAt };
  } catch (error) {
    const message =
      error instanceof Error
        ? error.name === "TimeoutError"
          ? "Timeout 15s"
          : error.message
        : String(error);
    return { items: [], error: message, durationMs: Date.now() - startedAt };
  }
}

export async function fetchOgImage(url: string, timeoutMs = 8_000): Promise<string | null> {
  try {
    const response = await fetch(url, {
      redirect: "follow",
      headers: {
        "user-agent": USER_AGENT,
        accept: "text/html,application/xhtml+xml",
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) return null;
    const html = await response.text();
    return extractOgImage(html, response.url || url);
  } catch {
    return null;
  }
}
