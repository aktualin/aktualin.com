import type { MetadataRoute } from "next";
import {
  getCategorySlugs,
  getPageSlugs,
  getSitemapArticles,
  getTopicSlugs,
  getAuthorSlugs,
} from "@/lib/content";
import { siteUrl } from "@/lib/seo";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const [articles, categorySlugs, topicSlugs, pages, authorSlugs] = await Promise.all([
    getSitemapArticles(),
    getCategorySlugs(),
    getTopicSlugs(),
    getPageSlugs(),
    getAuthorSlugs(),
  ]);

  const staticEntries: MetadataRoute.Sitemap = [
    { url: `${base}/`, changeFrequency: "hourly", priority: 1 },
    { url: `${base}/cari`, changeFrequency: "monthly", priority: 0.3 },
    { url: `${base}/topik`, changeFrequency: "daily", priority: 0.6 },
  ];

  const categoryEntries: MetadataRoute.Sitemap = categorySlugs.map((slug) => ({
    url: `${base}/${slug}`,
    changeFrequency: "hourly",
    priority: 0.8,
  }));

  const topicEntries: MetadataRoute.Sitemap = topicSlugs.map((slug) => ({
    url: `${base}/topik/${slug}`,
    changeFrequency: "daily",
    priority: 0.6,
  }));

  const authorEntries: MetadataRoute.Sitemap = authorSlugs.map((slug) => ({
    url: `${base}/penulis/${slug}`,
    changeFrequency: "weekly",
    priority: 0.5,
  }));

  const articleEntries: MetadataRoute.Sitemap = articles.map((article) => ({
    url: `${base}/artikel/${article.slug}`,
    lastModified: article.updatedAt,
    changeFrequency: "daily",
    priority: 0.9,
  }));

  const pageEntries: MetadataRoute.Sitemap = pages.map((page) => ({
    url: `${base}/halaman/${page.slug}`,
    lastModified: page.updatedAt.toISOString(),
    changeFrequency: "monthly",
    priority: 0.4,
  }));

  return [
    ...staticEntries,
    ...categoryEntries,
    ...topicEntries,
    ...authorEntries,
    ...articleEntries,
    ...pageEntries,
  ];
}
