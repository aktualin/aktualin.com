import { sendReaderDigest } from "@/lib/reader-notifications/digest";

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

  try {
    const result = await sendReaderDigest({ dryRun });
    return Response.json({ success: result.status !== "FAILED", dryRun, ...result });
  } catch (error) {
    console.error("[cron/reader-digest] Gagal:", error);
    return Response.json(
      { success: false, error: { code: "DIGEST_FAILED", message: "Digest notifikasi gagal." } },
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
