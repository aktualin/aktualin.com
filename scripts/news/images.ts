import "dotenv/config";
import { prisma } from "../../src/lib/prisma";

// `npm run news:images -- [--limit 18] [--force] [--dry-run] [--offset 0]`
// Passes are independent: --offset/--limit slices (same createdAt order) let
// several processes cover disjoint drafts in parallel.
//
// Gives every AI draft a licensed cover image: search Openverse (CC-licensed
// pool), fall back to Wikimedia Commons, download the bytes into our own
// bucket, register a MediaAsset with caption/credit/license attribution, and
// attach it as the article cover. Articles that already have a cover are
// skipped unless --force is given. Nothing is hotlinked into place.

const USER_AGENT = "AktualinNewsBot/1.0 (https://aktualin.com; newsroom@aktualin.com)";

interface ImageHit {
  url: string;
  title: string;
  creator: string | null;
  license: string | null;
  width: number | null;
  height: number | null;
  source: string;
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
    "ada", "apa", "bisa", "cara", "cek", "ini", "jadi", "kembali", "lengkap",
    "mulai", "pada", "saat", "setelah", "tanpa", "terkait", "vs",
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

function buildQueries(title: string, categorySlug: string | null): string[] {
  const queries: string[] = [];
  const primary = searchTerms(title);
  if (primary) queries.push(primary);
  // Drop numbers/years which often poison search.
  const noNumbers = primary.replace(/\d+/g, " ").replace(/\s+/g, " ").trim();
  if (noNumbers && noNumbers !== primary && noNumbers.split(" ").length >= 2) queries.push(noNumbers);
  // A shorter 3-word variant.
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

async function searchOpenverse(query: string): Promise<ImageHit[]> {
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

async function searchCommons(query: string): Promise<ImageHit[]> {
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

function pickHit(hits: ImageHit[]): ImageHit | null {
  if (hits.length === 0) return null;
  // Prefer landscape frames at least 800px wide (covers render 16/9).
  const suitable = hits.filter(
    (hit) => (hit.width ?? 0) >= 800 && (hit.height ?? 0) >= 450,
  );
  return suitable[0] ?? hits[0];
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

async function uniqueHandle(base: string): Promise<string> {
  let candidate = base;
  for (let n = 2; ; n += 1) {
    const clash = await prisma.mediaAsset.findUnique({
      where: { handle: candidate },
      select: { id: true },
    });
    if (!clash) return candidate;
    candidate = `${base}-${n}`;
  }
}

function flagValue(argv: string[], name: string): string | undefined {
  const direct = argv.find((arg) => arg.startsWith(`${name}=`));
  if (direct) return direct.slice(name.length + 1);
  const index = argv.indexOf(name);
  return index >= 0 ? argv[index + 1] : undefined;
}

async function main() {
  const argv = process.argv.slice(2);
  const limitRaw = Number(flagValue(argv, "--limit") ?? 18);
  const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.trunc(limitRaw) : 18;
  const force = argv.includes("--force");
  const dryRun = argv.includes("--dry-run");
  const onlySlug = flagValue(argv, "--slug");
  const queryOverride = flagValue(argv, "--query");
  const offsetRaw = Number(flagValue(argv, "--offset") ?? 0);
  const offset = Number.isFinite(offsetRaw) && offsetRaw > 0 ? Math.trunc(offsetRaw) : 0;

  const articles = await prisma.article.findMany({
    where: {
      status: "DRAFT",
      aiAssisted: true,
      ...(force ? {} : { coverId: null }),
      ...(onlySlug ? { slug: onlySlug } : {}),
    },
    orderBy: { createdAt: "asc" },
    skip: offset,
    take: limit,
    select: { id: true, slug: true, title: true, coverId: true, category: { select: { slug: true } } },
  });

  console.log(`[images] ${articles.length} draft ditargetkan${dryRun ? " (DRY-RUN)" : ""}…`);
  if (articles.length === 0) {
    console.log("[images] Tidak ada draft AI tanpa cover. Jalankan npm run news:generate dulu.");
    return;
  }

  // Storage is imported lazily: a dry run (or a host without bucket env)
  // must still be able to search and report.
  const storage = dryRun ? null : await import("../../src/lib/storage");

  let done = 0;
  let failed = 0;

  for (const article of articles) {
    const categorySlug = (article as { category?: { slug: string } | null }).category?.slug ?? null;
    const queries = queryOverride ? [queryOverride] : buildQueries(article.title, categorySlug);
    // Collect multiple candidates so a 403/blocked download can fall through.
    const candidates: Array<{ hit: ImageHit; query: string }> = [];
    try {
      for (const q of queries) {
        const ov = await searchOpenverse(q);
        for (const h of ov) candidates.push({ hit: h, query: q });
        const cm = await searchCommons(q);
        for (const h of cm) candidates.push({ hit: h, query: q });
        // Enough to try a few downloads.
        if (candidates.length >= 12) break;
      }
    } catch (error) {
      console.error(`  ✗ pencarian gagal untuk "${article.title}": ${error instanceof Error ? error.message : String(error)}`);
      failed += 1;
      continue;
    }

    // De-dup by URL, prefer landscape/large (Commons first among ties tends to be more downloadable).
    const seen = new Set<string>();
    const uniq = candidates.filter((c) => { if (seen.has(c.hit.url)) return false; seen.add(c.hit.url); return true; });
    uniq.sort((a, b) => {
      const sa = (a.hit.width ?? 0) >= 800 && (a.hit.height ?? 0) >= 450 ? 1 : 0;
      const sb = (b.hit.width ?? 0) >= 800 && (b.hit.height ?? 0) >= 450 ? 1 : 0;
      if (sb !== sa) return sb - sa;
      const ca = a.hit.source === "Wikimedia Commons" ? 1 : 0;
      const cb = b.hit.source === "Wikimedia Commons" ? 1 : 0;
      return cb - ca;
    });

    if (uniq.length === 0) {
      console.warn(`  ! tidak ada gambar berlisensi untuk "${article.title}" (dicoba: ${queries.join(" | ")})`);
      failed += 1;
      continue;
    }

    if (dryRun) {
      console.log(`[images] ${article.slug} ← ${uniq[0].hit.source}: ${uniq[0].hit.title} (${uniq[0].query})`);
      done += 1;
      continue;
    }

    let attached = false;
    for (const { hit, query: usedQuery } of uniq.slice(0, 10)) {
      try {
        console.log(`[images] coba ${article.slug} ← ${hit.source}: ${hit.title} (${usedQuery})`);
        const { bytes, mimeType } = await downloadImage(hit.url);
        const lockedStorage = storage;
        if (!lockedStorage) throw new Error("Storage tidak terkonfigurasi.");
        const ext = extensionFor(mimeType, hit.url);
        const storageKey = lockedStorage.buildStorageKey({
          kind: "image",
          basename: slugify(article.title),
          hash: lockedStorage.contentHash(bytes),
          ext,
        });
        const url = await lockedStorage.putObject({ key: storageKey, body: bytes, contentType: mimeType });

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
            handle: await uniqueHandle(slugify(article.title)),
          },
        });

        await prisma.article.update({
          where: { id: article.id },
          data: { coverId: asset.id, socialImageId: asset.id },
        });
        done += 1;
        attached = true;
        console.log(`  ✓ cover terpasang (${asset.handle}, ${Math.round(bytes.byteLength / 1024)} KB)`);
        break;
      } catch (error) {
        console.warn(`  ↷ gagal kandidat ini (${hit.source}): ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    if (!attached) {
      failed += 1;
      console.error(`  ✗ semua kandidat gambar gagal untuk "${article.title}"`);
    }
  }

  console.log(`\n[images] Selesai. Berhasil: ${done}, gagal/dilewati: ${failed}.`);
}

main()
  .catch((error: unknown) => {
    console.error("[images] Gagal:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
