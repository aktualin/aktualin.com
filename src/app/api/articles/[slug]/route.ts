import { getArticle, getRelatedArticles } from "@/lib/content";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const article = await getArticle(slug);

  if (!article) {
    return Response.json({ error: "Artikel tidak ditemukan" }, { status: 404 });
  }

  const related = await getRelatedArticles(slug);
  return Response.json({ data: article, related });
}
