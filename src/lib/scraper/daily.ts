import "server-only";
import { prisma } from "@/lib/prisma";
import { sendTelegram, fmtDuration, telegramConfigured } from "@/lib/telegram";
import { searchSerpApiNews, isLikelyArticleUrl, normalizeUrl } from "@/lib/serpapi";
import { fetchHtml, extractArticleFromHtml, extractLinksFromListing, hostName } from "./extract";
import { importExtractedArticle, type ImportResult } from "./import";

export interface DailyScrapeOptions {
  dryRun?: boolean;
  cronRunId?: string | null;
  sourceId?: string; // run single source
  maxSources?: number;
}

export interface DailyScrapeReport {
  ok: boolean;
  dryRun: boolean;
  startedAt: string;
  finishedAt: string;
  sources: number;
  found: number;
  imported: number;
  published: number;
  /** Dry-run only: how many articles *would* have been published. */
  wouldPublish: number;
  skipped: number;
  failed: number;
  articles: Array<{ title: string; slug?: string; url: string }>;
  errors: string[];
  /** Skip reasons from this run (title: reason) — for the Telegram summary. */
  skipNotes: string[];
}

const DAILY_CAP = () => Math.max(1, Number(process.env.SCRAPER_DAILY_CAP || 50));
const AUTHOR_EMAIL = () => process.env.SCRAPER_AUTHOR_EMAIL?.trim() || "redaksi-otomatis@aktualin.com";

async function resolveAuthorId(): Promise<string> {
  // Prefer configured author email, then redaksi@aktualin.com, then first ADMIN.
  const byEmail = await prisma.user.findFirst({
    where: { email: { in: [AUTHOR_EMAIL(), "redaksi-otomatis@aktualin.com", "redaksi@aktualin.com"] }, isActive: true },
    select: { id: true },
    orderBy: { createdAt: "asc" },
  });
  if (byEmail) return byEmail.id;
  const admin = await prisma.user.findFirst({ where: { role: "ADMIN", isActive: true }, select: { id: true }, orderBy: { createdAt: "asc" } });
  if (!admin) throw new Error("Tidak ada user ADMIN aktif untuk author scrape.");
  return admin.id;
}

function sleep(ms: number) { return new Promise((r) => setTimeout(r, ms)); }

async function collectUrls(source: { kind: string; target: string; linkSelector: string | null; maxItems: number }): Promise<string[]> {
  if (source.kind === "SERPAPI") {
    const items = await searchSerpApiNews({ query: source.target, num: Math.max(10, source.maxItems * 3) });
    return items.map((i) => i.link).filter((u) => isLikelyArticleUrl(u)).slice(0, source.maxItems * 3);
  }
  // PAGE: fetch and either treat as article itself or extract links
  const html = await fetchHtml(source.target);
  const links = extractLinksFromListing(html, source.target, source.linkSelector, Math.max(10, source.maxItems * 4));
  if (links.length > 0) return links.slice(0, source.maxItems * 4);
  // maybe the target IS an article page
  const norm = normalizeUrl(source.target);
  return norm ? [norm] : [];
}

export async function runDailyScrape(options: DailyScrapeOptions = {}): Promise<DailyScrapeReport> {
  const started = Date.now();
  const report: DailyScrapeReport = {
    ok: true, dryRun: options.dryRun ?? false, startedAt: new Date(started).toISOString(), finishedAt: "",
    sources: 0, found: 0, imported: 0, published: 0, wouldPublish: 0, skipped: 0, failed: 0, articles: [], errors: [], skipNotes: [],
  };

  const sources = await prisma.scrapeSource.findMany({
    where: { isActive: true, ...(options.sourceId ? { id: options.sourceId } : {}) },
    orderBy: { createdAt: "asc" },
    take: options.maxSources ?? 50,
  });
  report.sources = sources.length;

  const cap = DAILY_CAP();
  await sendTelegram(`🟢 Scrape harian mulai · 07:00 WIB\nSumber aktif: ${sources.length}\nCap: ${cap} artikel\nMode: ${report.dryRun ? "DRY-RUN" : "LIVE"}`);

  if (sources.length === 0) {
    report.finishedAt = new Date().toISOString();
    await sendTelegram("⚠️ Scrape harian: tidak ada sumber aktif. Tambah sumber di /admin/scrape.");
    return report;
  }

  const authorId = report.dryRun ? "dry-run" : await resolveAuthorId();
  const seenUrls = new Set<string>();

  for (const source of sources) {
    if (report.published + report.wouldPublish >= cap) { report.errors.push("Cap harian tercapai"); break; }
    const run = await prisma.scrapeRun.create({
      data: { sourceId: source.id, trigger: report.dryRun ? "TEST" : options.cronRunId ? "CRON" : "MANUAL", status: "RUNNING" },
      select: { id: true },
    });
    let found = 0, imported = 0, published = 0, failed = 0;
    // Items that passed validation (a dry-run writes none of them, but the
    // per-source maxItems budget and the SUCCESS/PARTIAL status still need it).
    let okCount = 0;
    const items: Array<Record<string, unknown>> = [];
    try {
      const urls = await collectUrls(source);
      // de-dupe against this run
      const unique = urls.filter((u) => { if (seenUrls.has(u)) return false; seenUrls.add(u); return true; });
      found = unique.length;
      report.found += found;

      for (const url of unique.slice(0, source.maxItems * 2)) {
        if (report.published + report.wouldPublish >= cap) break;
        if (okCount >= source.maxItems) break;
        try {
          const html = await fetchHtml(url);
          const extracted = extractArticleFromHtml(html, url);
          const result = await importExtractedArticle(extracted, {
            categorySlug: source.categorySlug,
            allowFullText: source.allowFullText,
            authorId,
            dryRun: report.dryRun,
            cronRunId: options.cronRunId ?? null,
          });
          if (result.skipped) {
            report.skipped += 1;
            report.skipNotes.push(`${String(result.title ?? extracted.title).slice(0, 60)}: ${result.reason}`);
            items.push({ url, status: "skipped", reason: result.reason, title: extracted.title });
          } else if (result.ok) {
            okCount += 1;
            const title = result.title || extracted.title;
            if (report.dryRun) {
              // Nothing is written in dry-run, so count it separately instead
              // of claiming it was published.
              report.wouldPublish += 1;
              report.articles.push({ title, slug: result.slug, url });
              items.push({ url, status: "dry-run", slug: result.slug, title });
            } else {
              imported += 1; published += 1;
              report.imported += 1; report.published += 1;
              report.articles.push({ title, slug: result.slug, url });
              items.push({ url, status: "published", slug: result.slug, title });
            }
          } else {
            failed += 1; report.failed += 1;
            items.push({ url, status: "failed", reason: result.reason, title: extracted.title });
          }
        } catch (err) {
          failed += 1; report.failed += 1;
          const msg = err instanceof Error ? err.message : String(err);
          items.push({ url, status: "failed", reason: msg });
          report.errors.push(`${hostName(url)}: ${msg}`);
        }
        await sleep(400); // be gentle
      }

      const sourceEmoji = failed > 0 ? "⚠️" : okCount > 0 ? "✅" : "ℹ️";
      await sendTelegram(`${sourceEmoji} Sumber selesai: ${source.name}\nDitemukan: ${found} · Valid: ${okCount} · Gagal: ${failed}`);

      await prisma.scrapeRun.update({
        where: { id: run.id },
        data: { status: failed > 0 && okCount === 0 ? "FAILED" : failed > 0 ? "PARTIAL" : "SUCCESS", finishedAt: new Date(), found, imported, published, failed, items: items as any },
      });
      await prisma.scrapeSource.update({ where: { id: source.id }, data: { lastRunAt: new Date(), lastError: failed > 0 ? items.filter(i=>i.status==="failed").slice(0,2).map(i=>String(i.reason||"")).join("; ") : null } });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      report.failed += 1; report.errors.push(`${source.name}: ${msg}`);
      await prisma.scrapeRun.update({ where: { id: run.id }, data: { status: "FAILED", finishedAt: new Date(), found, imported, published, failed, error: msg, items: items as any } });
      await prisma.scrapeSource.update({ where: { id: source.id }, data: { lastRunAt: new Date(), lastError: msg.slice(0, 300) } });
    }
  }

  report.finishedAt = new Date().toISOString();
  const duration = fmtDuration(Date.now() - started);
  const lines = [
    `${report.dryRun ? "🧪" : report.published > 0 ? "✅" : report.failed > 0 ? "⚠️" : "ℹ️"} Scrape harian selesai${report.dryRun ? " (DRY-RUN)" : ""}`,
    `${report.dryRun ? `Akan tayang: ${report.wouldPublish}` : `Tayang: ${report.published}`} · Skip: ${report.skipped} · Gagal: ${report.failed}`,
    `Ditemukan: ${report.found} dari ${report.sources} sumber · ${duration}`,
  ];
  for (const a of report.articles.slice(0, 10)) {
    lines.push(`• ${a.title.slice(0, 90)}`);
    if (a.url) lines.push(`  🔗 ${a.url}`);
  }
  if (report.articles.length > 10) lines.push(`…dan ${report.articles.length - 10} lainnya`);
  if (report.errors.length > 0) lines.push(`\nError: ${report.errors.slice(0, 3).join(" | ").slice(0, 400)}`);
  if (report.skipNotes.length > 0) lines.push(`Skip: ${report.skipNotes.slice(0, 6).join(" | ").slice(0, 600)}`);
  await sendTelegram(lines.join("\n"));

  return report;
}
