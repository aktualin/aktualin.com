import { randomUUID } from "node:crypto";
import { runDailyScrape } from "@/lib/scraper/daily";
import { sendTelegram } from "@/lib/telegram";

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
    return Response.json({ success: false, error: { code: "CRON_NOT_CONFIGURED", message: "CRON_SECRET belum diatur." } }, { status: 503 });
  }
  if (!authorized(request)) {
    return Response.json({ success: false, error: { code: "UNAUTHORIZED", message: "Token cron tidak valid." } }, { status: 401 });
  }

  const url = new URL(request.url);
  const dryRun = url.searchParams.get("dry") === "1";
  const sourceId = url.searchParams.get("sourceId") || undefined;
  const cronRunId = request.headers.get("x-cron-run-id")?.trim() || randomUUID();

  try {
    const report = await runDailyScrape({ dryRun, cronRunId, sourceId });
    return Response.json({ success: true, runId: cronRunId, ...report });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[cron/scrape-daily] gagal:", error);
    await sendTelegram(`❌ Scrape harian gagal fatal\n${message.slice(0, 500)}`);
    return Response.json({ success: false, runId: cronRunId, error: { code: "SCRAPE_FAILED", message } }, { status: 500 });
  }
}

export async function POST(request: Request) { return handle(request); }
export async function GET(request: Request) { return handle(request); }
