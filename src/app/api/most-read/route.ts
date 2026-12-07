import { getMostRead } from "@/lib/content";

export async function GET(request: Request) {
  const limit = Math.min(20, Math.max(1, Number(new URL(request.url).searchParams.get("limit") ?? 10) || 10));
  return Response.json({ data: await getMostRead(limit) });
}
