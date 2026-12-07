import { getBreakingArticles, getLatestArticles, getTopStories } from "@/lib/content";

export async function GET(request: Request) {
  const searchParams = new URL(request.url).searchParams;
  const limit = Math.min(50, Math.max(1, Number(searchParams.get("limit") ?? 10) || 10));
  const skip = Math.max(0, Number(searchParams.get("skip") ?? 0) || 0);
  const filter = searchParams.get("filter");

  if (filter === "breaking") {
    return Response.json({ data: await getBreakingArticles(limit) });
  }

  if (filter === "featured") {
    return Response.json({ data: await getTopStories(limit) });
  }

  return Response.json({ data: await getLatestArticles(limit, skip) });
}
