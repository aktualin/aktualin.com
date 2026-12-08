import { getNewsSitemapArticles } from "@/lib/content";
import { getStrings } from "@/lib/settings";
import { siteUrl } from "@/lib/seo";

// Google News sitemap: https://developers.google.com/search/docs/crawling-indexing/sitemaps/news-sitemap
// Only the last 48 hours are eligible, and the <news:*> namespace isn't
// supported by Next's MetadataRoute.Sitemap, so this is built by hand and
// kept uncached — freshness matters more than a cache hit here.
function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export async function GET() {
  const [articles, strings] = await Promise.all([getNewsSitemapArticles(), getStrings()]);
  const base = siteUrl();
  const publicationName = escapeXml(strings["seo.news.publicationName"]);

  const urls = articles
    .map(
      (article) => `  <url>
    <loc>${escapeXml(`${base}/artikel/${article.slug}`)}</loc>
    <news:news>
      <news:publication>
        <news:name>${publicationName}</news:name>
        <news:language>id</news:language>
      </news:publication>
      <news:publication_date>${article.publishedAt}</news:publication_date>
      <news:title>${escapeXml(article.title)}</news:title>
    </news:news>
  </url>`,
    )
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">
${urls}
</urlset>`;

  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml",
      "Cache-Control": "public, max-age=0, s-maxage=300, stale-while-revalidate=60",
    },
  });
}
