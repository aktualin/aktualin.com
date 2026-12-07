import { getArticlesByCategory, getCategory } from "@/lib/content";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const searchParams = new URL(request.url).searchParams;
  const page = Math.max(1, Number(searchParams.get("page") ?? 1) || 1);
  const perPage = Math.min(50, Math.max(1, Number(searchParams.get("perPage") ?? 9) || 9));

  const category = await getCategory(slug);
  if (!category) {
    return Response.json({ error: "Kategori tidak ditemukan" }, { status: 404 });
  }

  const result = await getArticlesByCategory(slug, page, perPage);
  return Response.json({ category, ...result });
}
