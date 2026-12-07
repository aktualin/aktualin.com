import { searchArticles } from "@/lib/content";

export async function GET(request: Request) {
  const searchParams = new URL(request.url).searchParams;
  const query = searchParams.get("q") ?? "";
  const limit = Math.min(50, Math.max(1, Number(searchParams.get("limit") ?? 20) || 20));

  const results = await searchArticles(query, limit);
  return Response.json({ query, total: results.length, data: results });
}
