import { randomUUID } from "node:crypto";
import { runAutopilot } from "@/lib/news/autopilot";

// Orchestrator endpoint: ingest (if stale) -> pick viral candidate -> draft ->
// attach cover -> publish if gate passes. Triggered by pg_cron+pg_net every 15
// minutes (see prisma/migrations/*_news_autopilot_cron). Auth mirrors
// /api/cron/publish: CRON_SECRET Bearer/x-cron-secret. Fails closed.
export const maxDuration = 300;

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
  const dryRun = url.searchParams.get("dry") === "1";
  const skipIngest = url.searchParams.get("skip_ingest") === "1";
  const limitRaw = Number(url.searchParams.get("limit") ?? process.env.NEWS_AUTOPILOT_LIMIT ?? 1);
  const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(5, Math.trunc(limitRaw))) : 1;
  const dailyCapRaw = Number(process.env.NEWS_AUTOPILOT_DAILY_CAP ?? 96);
  const dailyCap = Number.isFinite(dailyCapRaw) ? Math.max(1, Math.trunc(dailyCapRaw)) : 96;
  const cronRunId = request.headers.get("x-cron-run-id")?.trim() || randomUUID();

  try {
    const report = await runAutopilot({ limit, dryRun, skipIngest, dailyCap, cronRunId });
    return Response.json({ success: true, runId: cronRunId, ...report });
  } catch (error) {
    console.error("[cron/news-autopilot] Gagal:", error);
    return Response.json(
      {
        success: false,
        runId: cronRunId,
        error: { code: "AUTOPILOT_FAILED", message: error instanceof Error ? error.message : "Autopilot gagal." },
      },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  return handle(request);
}

export async function GET(request: Request) {
  return handle(request);
}
