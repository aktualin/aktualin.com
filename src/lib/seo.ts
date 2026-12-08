import type { ArticleDetail } from "@/lib/content";
import type { Strings } from "@/lib/strings";

// Single source of truth for the site's canonical origin. Falls back to the
// production domain so a missing env var never breaks metadataBase/JSON-LD
// in a way that silently points at localhost.
export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "https://aktualin.com").replace(/\/$/, "");
}

export function absoluteUrl(path: string): string {
  return new URL(path, siteUrl()).toString();
}

export function buildNewsArticleJsonLd(article: ArticleDetail, strings: Strings) {
  const url = absoluteUrl(`/artikel/${article.slug}`);
  return {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: article.title,
    description: article.summary,
    image: article.cover ? [absoluteUrl(article.cover.url)] : undefined,
    datePublished: article.publishedAt,
    dateModified: article.updatedAt,
    author: {
      "@type": "Person",
      name: article.author.name,
    },
    publisher: {
      "@type": "Organization",
      name: strings["seo.publisher.name"],
      logo: {
        "@type": "ImageObject",
        url: strings["seo.publisher.logoUrl"],
      },
    },
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": url,
    },
    articleSection: article.category.name,
    keywords: article.topics.map((topic) => topic.name).join(", ") || undefined,
  };
}

export function buildBreadcrumbJsonLd(
  items: { name: string; path: string }[],
) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}
