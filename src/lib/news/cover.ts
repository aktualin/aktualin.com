import { contentHash } from "@/lib/storage";

// Finds a licensed cover image (Openverse, then Wikimedia Commons), downloads
// it into our own bucket, registers a MediaAsset, and attaches it to the
// article as cover + social image. Never hotlinks: bytes are copied to our
// storage. Reused by scripts/news/images.ts and the autopilot.

const USER_AGENT = "AktualinNewsBot/1.0 (https://aktualin.com; newsroom@aktualin.com)";

export interface ImageHit {
  url: string;
  title: string;
  creator: string | null;
  license: string | null;
  width: number | null;
  height: number | null;
  source: string;
}

export interface CoverArticle {
  id: string;
  slug: string;
  title: string;
  category?: { slug: string } | null;
}

export interface AttachCoverResult {
  ok: boolean;
  source?: string;
  handle?: string;
  bytes?: number;
  reason?: string;
}

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "gambar"
  );
}

function searchTerms(title: string): string {
  const stop = new Set([
    "dan", "di", "ke", "dari", "untuk", "dengan", "ini", "itu", "yang", "adalah",
    "pada", "oleh", "sebagai", "juga", "tidak", "akan", "baru", "terbaru",
    "ada", "apa", "bisa", "cara", "cek", "jadi", "kembali", "lengkap",
    "mulai", "saat", "setelah", "tanpa", "terkait", "vs",
  ]);
  return title
    .split(/[^A-Za-z0-9]+/)
    .filter((word) => word.length > 2 && !stop.has(word.toLowerCase()))
    .slice(0, 6)
    .join(" ");
}

const CATEGORY_FALLBACK_QUERY: Record<string, string[]> = {
  nasional: ["Indonesia government Jakarta", "Indonesia parliament", "Jakarta city"],
  ekonomi: ["Indonesia economy business", "stock market trading", "Jakarta business district"],
  internasional: ["international diplomacy world news", "United Nations meeting", "world map globe"],
  teknologi: ["technology digital computer", "smartphone technology", "computer server technology"],
  bisnis: ["business meeting corporate", "corporate office building", "business handshake"],
  olahraga: ["sports stadium football", "badminton sport", "football stadium crowd"],
  hiburan: ["entertainment music concert", "film cinema movie", "music performance stage"],
  "gaya-hidup": ["lifestyle home interior", "travel Indonesia tourism", "healthy lifestyle food"],
  viral: ["social media smartphone", "people smartphone internet", "crowd event Indonesia"],
};

export function buildQueries(title: string, categorySlug: string | null): string[] {
  const queries: string[] = [];
  const primary = searchTerms(title);
  if (primary) queries.push(primary);
  const noNumbers = primary.replace(/\b\d+\b/g, " ").replace(/\s+/g, " ").trim();
  if (noNumbers && noNumbers !== primary && noNumbers.split(" ").length >= 2) queries.push(noNumbers);
  const short = primary.split(" ").slice(0, 3).join(" ").trim();
  if (short && short !== primary && short !== noNumbers) queries.push(short);
  const fallbacks = CATEGORY_FALLBACK_QUERY[categorySlug ?? ""] ?? ["Indonesia news journalism"];
  for (const fb of fallbacks) if (!queries.includes(fb)) queries.push(fb);
  return queries;
}

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status} untuk ${url.slice(0, 80)}`);
  return response.json();
}

export async function searchOpenverse(query: string): Promise<ImageHit[]> {
  const url = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(query)}&page_size=8&license_type=all&filter_dead=false`;
  const json = (await fetchJson(url)) as {
    results?: Array<{
      url?: string;
      title?: string;
      creator?: string | null;
      license?: string | null;
      width?: number | null;
      height?: number | null;
    }>;
  };
  return (json.results ?? [])
    .filter((item) => item.url)
    .map((item) => ({
      url: item.url as string,
      title: item.title?.trim() || query,
      creator: item.creator?.trim() || null,
      license: item.license?.trim() || null,
      width: item.width ?? null,
      height: item.height ?? null,
      source: "Openverse",
    }));
}

export async function searchCommons(query: string): Promise<ImageHit[]> {
  const params = new URLSearchParams({
    action: "query",
    format: "json",
    generator: "search",
    gsrsearch: `${query} filetype:bitmap`,
    gsrnamespace: "6",
    gsrlimit: "8",
    prop: "imageinfo",
    iiprop: "url|size|extmetadata",
    iiurlwidth: "1600",
  });
  const json = (await fetchJson(`https://commons.wikimedia.org/w/api.php?${params}`)) as {
    query?: {
      pages?: Record<
        string,
        {
          title?: string;
          imageinfo?: Array<{
            url?: string;
            thumburl?: string;
            width?: number;
            height?: number;
            extmetadata?: { LicenseShortName?: { value?: string }; Artist?: { value?: string } };
          }>;
        }
      >;
    };
  };
  const pages = Object.values(json.query?.pages ?? {});
  const hits: ImageHit[] = [];
  for (const page of pages) {
    const info = page.imageinfo?.[0];
    const url = info?.thumburl || info?.url;
    if (!url) continue;
    const stripHtml = (value?: string) =>
      value?.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() || null;
    hits.push({
      url,
      title: page.title?.replace(/^File:/, "").replace(/\.[^.]+$/, "") || query,
      creator: stripHtml(info?.extmetadata?.Artist?.value),
      license: stripHtml(info?.extmetadata?.LicenseShortName?.value),
      width: info?.width ?? null,
      height: info?.height ?? null,
      source: "Wikimedia Commons",
    });
  }
  return hits;
}

function pickCandidates(queries: string[], hits: ImageHit[][]): Array<{ hit: ImageHit; query: string }> {
  const candidates: Array<{ hit: ImageHit; query: string }> = [];
  for (let i = 0; i < queries.length; i += 1) {
    for (const hit of hits[i] ?? []) candidates.push({ hit, query: queries[i] });
  }
  const seen = new Set<string>();
  const uniq = candidates.filter((c) => {
    if (seen.has(c.hit.url)) return false;
    seen.add(c.hit.url);
    return true;
  });
  uniq.sort((a, b) => {
    const sa = (a.hit.width ?? 0) >= 800 && (a.hit.height ?? 0) >= 450 ? 1 : 0;
    const sb = (b.hit.width ?? 0) >= 800 && (b.hit.height ?? 0) >= 450 ? 1 : 0;
    if (sb !== sa) return sb - sa;
    const ca = a.hit.source === "Wikimedia Commons" ? 1 : 0;
    const cb = b.hit.source === "Wikimedia Commons" ? 1 : 0;
    return cb - ca;
  });
  return uniq.slice(0, 10);
}

async function downloadImage(url: string): Promise<{ bytes: Buffer; mimeType: string }> {
  const response = await fetch(url, {
    headers: { "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(30_000),
    redirect: "follow",
  });
  if (!response.ok) throw new Error(`Unduhan gambar HTTP ${response.status}`);
  const mimeType = (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (!mimeType.startsWith("image/")) throw new Error(`Bukan gambar: ${mimeType || "(tanpa tipe)"}`);
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.byteLength === 0 || buffer.byteLength > 12 * 1024 * 1024) {
    throw new Error(`Ukuran gambar tidak wajar: ${buffer.byteLength} byte`);
  }
  return { bytes: buffer, mimeType };
}

function extensionFor(mimeType: string, url: string): string {
  const byMime: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
    "image/avif": "avif",
    "image/svg+xml": "svg",
  };
  if (byMime[mimeType]) return byMime[mimeType];
  const fromUrl = /\.([a-z0-9]{2,5})(?:\?|$)/i.exec(url)?.[1]?.toLowerCase();
  return fromUrl && ["jpg", "jpeg", "png", "webp", "gif", "avif"].includes(fromUrl)
    ? fromUrl.replace("jpeg", "jpg")
    : "jpg";
}

export async function findCoverCandidates(article: CoverArticle): Promise<Array<{ hit: ImageHit; query: string }>> {
  const queries = buildQueries(article.title, article.category?.slug ?? null);
  const results: ImageHit[][] = [];
  for (const q of queries) {
    const ov = await searchOpenverse(q).catch(() => []);
    const cm = await searchCommons(q).catch(() => []);
    results.push([...ov, ...cm]);
    if (results.flat().length >= 12) break;
  }
  return pickCandidates(queries, results);
}

export async function attachCoverForArticle(
  prisma: typeof import("@/lib/prisma").prisma,
  article: CoverArticle,
  options: { dryRun?: boolean } = {},
): Promise<AttachCoverResult> {
  const candidates = await findCoverCandidates(article);
  if (candidates.length === 0) {
    return { ok: false, reason: "tidak ada gambar berlisensi yang cocok" };
  }
  if (options.dryRun) {
    const first = candidates[0];
    return { ok: true, source: first.hit.source, reason: `dry-run: ${first.hit.title}` };
  }

  const storage = await import("@/lib/storage");
  for (const { hit } of candidates) {
    try {
      const { bytes, mimeType } = await downloadImage(hit.url);
      const ext = extensionFor(mimeType, hit.url);
      const hash = contentHash(bytes);
      const base = slugify(article.title);
      let handle = base;
      for (let n = 2; ; n += 1) {
        const clash = await prisma.mediaAsset.findUnique({ where: { handle }, select: { id: true } });
        if (!clash) break;
        handle = `${base}-${n}`;
      }
      const storageKey = storage.buildStorageKey({ kind: "image", basename: base, hash, ext });
      const url = await storage.putObject({ key: storageKey, body: bytes, contentType: mimeType });
      const creditParts = [hit.creator, hit.license ? `lisensi ${hit.license}` : null, hit.source]
        .filter(Boolean)
        .join(" · ");
      const asset = await prisma.mediaAsset.create({
        data: {
          kind: "IMAGE",
          url,
          storageKey,
          mimeType,
          byteSize: bytes.byteLength,
          alt: article.title,
          caption: hit.title,
          credit: creditParts || hit.source,
          width: hit.width,
          height: hit.height,
          handle,
        },
      });
      await prisma.article.update({
        where: { id: article.id },
        data: { coverId: asset.id, socialImageId: asset.id },
      });
      return { ok: true, source: hit.source, handle, bytes: bytes.byteLength };
    } catch {
      // try next candidate
    }
  }
  return { ok: false, reason: "semua kandidat gambar gagal diunduh/diunggah" };
}
