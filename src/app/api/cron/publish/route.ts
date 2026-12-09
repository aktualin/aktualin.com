import { randomUUID } from "node:crypto";
import { publishDueArticles } from "@/lib/publish";
import { invalidateArticle } from "@/lib/revalidate";

// Scheduler endpoint (Fase 11). Driven every 5 minutes by pg_cron + pg_net
// (see prisma/migrations/20261209150000_publish_cron) and, on Vercel, by the
// cron declared in vercel.json. Both callers must present CRON_SECRET as a
// Bearer token (or x-cron-secret header); without the env var set the route
// fails closed with 503 instead of publishing unauthenticated.

// No route-segment config: this Next version runs with cacheComponents, which
// rejects `dynamic`/`runtime` exports. The handler reads the request and
// touches the database on every call, so it is never statically evaluated.

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const header = request.headers.get("authorization") ?? "";
  const bearer = header.startsWith("Bearer ") ? header.slice("Bearer ".length).trim() : "";
  const direct = request.headers.get("x-cron-secret")?.trim() ?? "";
  return bearer === secret || direct === secret;
}

async function handle(request: Request) {
  if (!process.env.CRON_SECRET?.trim()) {
    return Response.json(
      { success: false, error: { code: "CRON_NOT_CONFIGURED", message: "CRON_SECRET belum diatur di environment." } },
      { status: 503 },
    );
  }
  if (!authorized(request)) {
    return Response.json(
      { success: false, error: { code: "UNAUTHORIZED", message: "Token cron tidak valid." } },
      { status: 401 },
    );
  }

  const url = new URL(request.url);
  const limitRaw = Number(url.searchParams.get("limit") ?? 20);
  const limit = Number.isFinite(limitRaw) ? limitRaw : 20;
  const dryRun = url.searchParams.get("dry") === "1";
  const cronRunId = request.headers.get("x-cron-run-id")?.trim() || randomUUID();

  try {
    const results = await publishDueArticles({ limit, cronRunId, dryRun });

    if (!dryRun) {
      for (const result of results.filter((r) => r.outcome === "PUBLISHED")) {
        invalidateArticle({ id: result.articleId, slug: result.slug });
      }
    }

    return Response.json({
      success: true,
      runId: cronRunId,
      dryRun,
      processed: results.length,
      published: results.filter((r) => r.outcome === "PUBLISHED").map((r) => r.slug),
      blocked: results
        .filter((r) => r.outcome === "BLOCKED")
        .map((r) => ({ slug: r.slug, reasons: r.reasons })),
    });
  } catch (error) {
    console.error("[cron/publish] Gagal:", error);
    return Response.json(
      { success: false, error: { code: "PUBLISH_FAILED", message: "Scheduler publikasi gagal menjalankan tugas." } },
      { status: 500 },
    );
  }
}

// pg_net and manual triggers use POST; Vercel Cron uses GET. Same handler.
export async function POST(request: Request) {
  return handle(request);
}

export async function GET(request: Request) {
  return handle(request);
}
