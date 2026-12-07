import { getArticlesByTopic, getTopic } from "@/lib/content";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const topic = await getTopic(slug);

  if (!topic) {
    return Response.json({ error: "Topik tidak ditemukan" }, { status: 404 });
  }

  const limit = Math.min(50, Math.max(1, Number(new URL(request.url).searchParams.get("limit") ?? 12) || 12));
  return Response.json({ data: topic, articles: await getArticlesByTopic(slug, limit) });
}
