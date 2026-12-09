import { prisma } from "@/lib/prisma";
import { BudgetExhaustedError } from "@/lib/ai/client";
import { runIngest } from "./ingest";
import { generateDraftForCandidate } from "./generate-draft";
import { attachCoverForArticle } from "./cover";
import { evaluatePublishGate } from "@/lib/publish";
import { invalidateArticle, invalidateMedia } from "@/lib/revalidate";
import { NEWS_CATEGORY_SLUGS } from "./types";

export interface AutopilotOptions {
  limit?: number;
  dryRun?: boolean;
  /** Skip ingest even if stock is stale (useful for manual re-runs). */
  skipIngest?: boolean;
  /** Max age of freshest candidate before we ingest again. Default 30 min. */
  staleMinutes?: number;
  /** Daily published cap (safety). Default 96. */
  dailyCap?: number;
  /** Optional model override for diagnosis. */
  model?: string;
  cronRunId?: string | null;
}

export interface AutopilotReport {
  dryRun: boolean;
  startedAt: string;
  finishedAt: string;
  lock: "acquired" | "busy" | "skipped";
  ingested: boolean;
  ingestReason?: string;
  selected: Array<{ id: string; title: string; category: string; score: number; outlets: number }>;
  produced: Array<{
    candidateId: string;
    articleId?: string;
    slug?: string;
    outcome: "PUBLISHED" | "IN_REVIEW" | "DRAFT_ONLY" | "FAILED" | "DRY_RUN";
    reasons: string[];
    warnings: string[];
    cover?: { ok: boolean; source?: string; reason?: string };
  }>;
  stoppedReason?: string;
}

const LOCK_NAME = "news-autopilot";

function nowIso() {
  return new Date().toISOString();
}

async function ensureLockTable() {
  await prisma.$executeRawUnsafe(`
    create table if not exists public.news_autopilot_lock (
      name text primary key,
      locked_at timestamptz not null,
      locked_by text,
      expires_at timestamptz not null
    )`);
}

async function acquireLock(runId: string, leaseMinutes: number): Promise<boolean> {
  await ensureLockTable();
  const rows = await prisma.$queryRawUnsafe<Array<{ name: string }>>(`
    insert into public.news_autopilot_lock (name, locked_at, locked_by, expires_at)
    values ($1, now(), $2, now() + ($3 || ' minutes')::interval)
    on conflict (name) do update
      set locked_at = excluded.locked_at,
          locked_by = excluded.locked_by,
          expires_at = excluded.expires_at
      where public.news_autopilot_lock.expires_at < now()
    returning name`, LOCK_NAME, runId, String(leaseMinutes));
  return rows.length > 0;
}

async function releaseLock(runId: string) {
  await prisma.$executeRawUnsafe(
    `delete from public.news_autopilot_lock where name = $1 and (locked_by = $2 or expires_at < now())`,
    LOCK_NAME,
    runId,
  );
}

async function isStockStale(staleMinutes: number): Promise<{ stale: boolean; reason: string }> {
  const freshest = await prisma.newsCandidate.findFirst({
    where: { status: { in: ["NEW", "VERIFIED"] }, article: { is: null } },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });
  if (!freshest) return { stale: true, reason: "tidak ada kandidat yang belum dipakai" };
  const ageMs = Date.now() - freshest.createdAt.getTime();
  const stale = ageMs > staleMinutes * 60_000;
  return {
    stale,
    reason: stale
      ? `kandidat terbaru berumur ${Math.round(ageMs / 60_000)} menit`
      : `kandidat terbaru masih segar (${Math.round(ageMs / 60_000)} menit)`,
  };
}

async function countPublishedToday(): Promise<number> {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  return prisma.article.count({
    where: {
      aiAssisted: true,
      status: "PUBLISHED",
      publishedAt: { gte: start },
      deletedAt: null,
    },
  });
}

async function resolveAuthorId(): Promise<string> {
  const author =
    (await prisma.user.findFirst({
      where: { role: "ADMIN" },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    })) ??
    (await prisma.user.findFirst({
      where: { role: { in: ["WRITER", "REVIEWER"] } },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    }));
  if (!author) throw new Error("Tidak ada akun ADMIN/WRITER untuk author draft AI.");
  return author.id;
}

async function pickCandidates(limit: number) {
  // Pick fresh, unused candidates that have >=2 independent outlets.
  // We scan a wide pool and filter by outlet count in JS (schema has no outlet-count column).
  const pool = await prisma.newsCandidate.findMany({
    where: {
      status: { in: ["NEW", "VERIFIED"] },
      article: { is: null },
      publishedAt: { gte: new Date(Date.now() - 48 * 60 * 60 * 1000) },
    },
    include: { sources: { select: { outletName: true } } },
    orderBy: [{ trendingScore: "desc" }, { coverageScore: "desc" }, { publishedAt: "desc" }],
    take: 300,
  });

  const eligible = pool
    .map((c) => ({
      c,
      outlets: new Set(c.sources.map((s) => s.outletName.toLowerCase())).size,
    }))
    .filter((x) => x.outlets >= 2)
    // prefer stories corroborated by more outlets, then trending
    .sort((a, b) => b.outlets - a.outlets || b.c.trendingScore - a.c.trendingScore);

  // Spread across categories: take best per category round-robin so one hot
  // category doesn't monopolize every run.
  const byCategory = new Map<string, typeof eligible>();
  for (const item of eligible) {
    const arr = byCategory.get(item.c.categorySlug) ?? [];
    arr.push(item);
    byCategory.set(item.c.categorySlug, arr);
  }
  const picked: typeof eligible = [];
  const cats = [...NEWS_CATEGORY_SLUGS];
  while (picked.length < limit) {
    let added = false;
    for (const cat of cats) {
      const arr = byCategory.get(cat);
      if (!arr || arr.length === 0) continue;
      picked.push(arr.shift()!);
      added = true;
      if (picked.length >= limit) break;
    }
    if (!added) break;
  }
  // If round-robin couldn't fill (e.g. limit bigger), just top up by score.
  if (picked.length < limit) {
    const used = new Set(picked.map((p) => p.c.id));
    for (const item of eligible) {
      if (used.has(item.c.id)) continue;
      picked.push(item);
      if (picked.length >= limit) break;
    }
  }
  return picked;
}

export async function runAutopilot(options: AutopilotOptions = {}): Promise<AutopilotReport> {
  const startedAt = nowIso();
  const dryRun = options.dryRun ?? false;
  const limit = Math.max(1, Math.min(5, options.limit ?? 1));
  const staleMinutes = options.staleMinutes ?? 30;
  const dailyCap = options.dailyCap ?? 96;
  const runId = options.cronRunId ?? `autopilot-${Date.now()}`;

  const report: AutopilotReport = {
    dryRun,
    startedAt,
    finishedAt: startedAt,
    lock: "skipped",
    ingested: false,
    selected: [],
    produced: [],
  };

  if (!dryRun) {
    const got = await acquireLock(runId, 15);
    if (!got) {
      report.lock = "busy";
      report.stoppedReason = "run lain masih berjalan (lock aktif)";
      report.finishedAt = nowIso();
      return report;
    }
    report.lock = "acquired";
  } else {
    report.lock = "skipped";
  }

  try {
    const today = await countPublishedToday();
    if (today >= dailyCap) {
      report.stoppedReason = `daily cap tercapai (${today}/${dailyCap})`;
      return report;
    }

    if (!options.skipIngest) {
      const stock = await isStockStale(staleMinutes);
      report.ingestReason = stock.reason;
      if (stock.stale) {
        if (dryRun) {
          report.ingested = false;
          report.ingestReason = `${stock.reason} (dry-run: ingest dilewati)`;
        } else {
          await runIngest(prisma, {
            windowHours: 24,
            target: 180,
            perCategory: 20,
            maxWindowHours: 72,
            maxOgImageFetches: 20,
            onProgress: (m) => console.log(`[autopilot/ingest] ${m}`),
          });
          report.ingested = true;
        }
      }
    } else {
      report.ingestReason = "ingest dilewati (--skip-ingest)";
    }

    const remaining = Math.min(limit, dailyCap - today);
    const picked = await pickCandidates(remaining);
    report.selected = picked.map(({ c, outlets }) => ({
      id: c.id,
      title: (c.editorialTitle?.trim() || c.originalTitle).trim(),
      category: c.categorySlug,
      score: c.trendingScore,
      outlets,
    }));

    if (picked.length === 0) {
      report.stoppedReason = "tidak ada kandidat viral layak (butuh >=2 outlet, <48 jam, belum dipakai)";
      return report;
    }

    const authorId = dryRun ? "dry-run" : await resolveAuthorId();

    for (const { c, outlets } of picked) {
      const label = (c.editorialTitle?.trim() || c.originalTitle).trim();
      if (dryRun) {
        report.produced.push({
          candidateId: c.id,
          outcome: "DRY_RUN",
          reasons: [],
          warnings: [],
          cover: { ok: false, reason: "dry-run" },
        });
        console.log(`[autopilot][dry-run] pilih ${c.categorySlug}: ${label} (score ${c.trendingScore.toFixed(1)}, ${outlets} outlet)`);
        continue;
      }

      try {
        const draft = await generateDraftForCandidate({
          candidateId: c.id,
          authorId,
          model: options.model,
          minSources: 2,
          allowSingleSource: false,
        });

        const article = await prisma.article.findUnique({
          where: { id: draft.articleId },
          select: {
            id: true,
            slug: true,
            title: true,
            contentText: true,
            deletedAt: true,
            coverId: true,
            category: { select: { slug: true } },
            sources: { select: { outletName: true, title: true, excerpt: true } },
          },
        });
        if (!article) throw new Error("Draft baru tidak ditemukan setelah dibuat.");

        // Cover: best-effort. Failure must not block publish.
        let cover: { ok: boolean; source?: string; reason?: string } = { ok: false, reason: "dilewati" };
        if (!article.coverId) {
          try {
            const coverResult = await attachCoverForArticle(prisma, article, { dryRun: false });
            cover = { ok: coverResult.ok, source: coverResult.source, reason: coverResult.reason };
          } catch (err) {
            cover = { ok: false, reason: err instanceof Error ? err.message : String(err) };
          }
        } else {
          cover = { ok: true, reason: "sudah ada" };
        }

        // Re-read for gate (cover doesn't affect gate, but keep it simple).
        const gate = evaluatePublishGate(article);
        if (gate.ok) {
          const publishedAt = new Date();
          await prisma.article.update({
            where: { id: article.id },
            data: { status: "PUBLISHED", publishedAt },
          });
          await prisma.articlePublishLog.create({
            data: {
              articleId: article.id,
              outcome: "PUBLISHED",
              cronRunId: runId,
              errorMessage: [
                cover.ok ? null : cover.reason ? `Cover: ${cover.reason}` : null,
                gate.warnings.length ? `Warning: ${gate.warnings.join(" ")}` : null,
              ].filter(Boolean).join(" | ") || null,
            },
          });
          invalidateArticle({ id: article.id, slug: article.slug });
          invalidateMedia();
          report.produced.push({
            candidateId: c.id,
            articleId: article.id,
            slug: article.slug,
            outcome: "PUBLISHED",
            reasons: [],
            warnings: gate.warnings,
            cover,
          });
          console.log(`[autopilot] PUBLISHED ${article.slug} (${c.categorySlug}, score ${c.trendingScore.toFixed(1)})`);
        } else {
          await prisma.article.update({
            where: { id: article.id },
            data: { status: "IN_REVIEW" },
          });
          await prisma.articlePublishLog.create({
            data: {
              articleId: article.id,
              outcome: "BLOCKED",
              errorCode: "PUBLISH_GATE",
              errorMessage: gate.reasons.join(" "),
              cronRunId: runId,
            },
          });
          report.produced.push({
            candidateId: c.id,
            articleId: article.id,
            slug: article.slug,
            outcome: "IN_REVIEW",
            reasons: gate.reasons,
            warnings: gate.warnings,
            cover,
          });
          console.log(`[autopilot] IN_REVIEW ${article.slug}: ${gate.reasons.join("; ")}`);
        }
      } catch (error) {
        if (error instanceof BudgetExhaustedError) {
          report.stoppedReason = `budget habis: ${error.message}`;
          report.produced.push({ candidateId: c.id, outcome: "FAILED", reasons: [error.message], warnings: [] });
          break;
        }
        const message = error instanceof Error ? error.message : String(error);
        report.produced.push({ candidateId: c.id, outcome: "FAILED", reasons: [message], warnings: [] });
        console.error(`[autopilot] gagal ${label}: ${message}`);
      }
    }

    return report;
  } finally {
    report.finishedAt = nowIso();
    if (!dryRun && report.lock === "acquired") {
      await releaseLock(runId).catch(() => undefined);
    }
  }
}
