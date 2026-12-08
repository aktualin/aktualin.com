import type { Metadata } from "next";
import type { ArticleDetail } from "@/lib/content";
import type { Strings } from "@/lib/strings";
import { deriveKeywords, parseKeywords, SEO_LIMITS, truncateText } from "@/lib/seo-text";

// Single source of truth for the site's canonical origin. Falls back to the
// production domain so a missing env var never breaks metadataBase/JSON-LD
// in a way that silently points at localhost.
export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "https://aktualin.com").replace(/\/$/, "");
}

export function absoluteUrl(path: string): string {
  return new URL(path, siteUrl()).toString();
}

export interface ArticleSeoImage {
  url: string;
  width: number;
  height: number;
  alt: string;
}

export interface ArticleSeo {
  // Final <title> text, pre-template. Templates append the site name in code.
  title: string;
  description: string;
  keywords: string[];
  canonical: string;
  image: ArticleSeoImage | null;
  noIndex: boolean;
}

// Fallback social card when an article has neither a social image nor a usable
// cover. Covers that are portrait produce bad 1.91:1 share previews, so they
// yield to the branded default card instead of being cropped into nothing.
const FALLBACK_OG_IMAGE: ArticleSeoImage = {
  url: "/og-default.png",
  width: 1200,
  height: 630,
  alt: "Aktualin",
};

function selectShareImage(article: ArticleDetail) {
  const social = article.socialImage;
  if (social) return social;
  const cover = article.cover;
  const width = article.coverWidth;
  const height = article.coverHeight;
  if (cover && width && height && width > height) {
    return { ...cover, width, height, alt: cover.alt || article.title };
  }
  return null;
}

function toImageAsset(
  asset: { url: string; width?: number | null; height?: number | null; alt?: string | null } | null | undefined,
  title: string,
): ArticleSeoImage | null {
  if (!asset) return FALLBACK_OG_IMAGE;
  return {
    url: absoluteUrl(asset.url),
    width: asset.width ?? FALLBACK_OG_IMAGE.width,
    height: asset.height ?? FALLBACK_OG_IMAGE.height,
    alt: asset.alt?.trim() || title,
  };
}

/**
 * Resolve the final SEO surface for one article: editor overrides first, then
 * sensible fallbacks derived from the content itself. Keeps title, description,
 * keywords, canonical and social image in one place so the page metadata and
 * the JSON-LD never drift apart.
 */
export function resolveArticleSeo(article: ArticleDetail, strings: Strings): ArticleSeo {
  const title = (article.seoTitle ?? "").trim() || article.title;
  const description = truncateText(
    (article.seoDescription ?? "").trim() || article.summary,
    SEO_LIMITS.description,
  );
  const keywords =
    article.seoKeywords && article.seoKeywords.trim()
      ? parseKeywords(article.seoKeywords)
      : deriveKeywords({
          title: article.title,
          summary: article.summary,
          category: article.category.name,
          topics: article.topics.map((topic) => topic.name),
          limit: SEO_LIMITS.keywords,
        });
  const image = toImageAsset(selectShareImage(article), article.title);
  const canonicalOverride = (article.canonicalUrl ?? "").trim();
  const canonical = canonicalOverride
    ? canonicalOverride
    : absoluteUrl(`/artikel/${article.slug}`);

  return {
    title,
    description,
    keywords,
    canonical,
    image,
    noIndex: Boolean(article.noIndex),
  };
}

export function buildArticleMetadata(article: ArticleDetail, strings: Strings): Metadata {
  const seo = resolveArticleSeo(article, strings);

  return {
    title: seo.title,
    description: seo.description,
    keywords: seo.keywords.length ? seo.keywords.join(", ") : undefined,
    alternates: { canonical: seo.canonical },
    robots: seo.noIndex
      ? { index: false, follow: false }
      : {
          index: true,
          follow: true,
          googleBot: { index: true, follow: true, "max-image-preview": "large" },
        },
    openGraph: {
      title: seo.title,
      description: seo.description,
      url: seo.canonical,
      siteName: strings["seo.site.name"],
      locale: "id_ID",
      type: "article",
      publishedTime: article.publishedAt ?? undefined,
      modifiedTime: article.updatedAt ?? undefined,
      authors: [article.author.name],
      section: article.category.name,
      images: seo.image ? [seo.image] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      site: strings["seo.twitter.handle"],
      title: seo.title,
      description: seo.description,
      images: seo.image ? [seo.image] : undefined,
    },
  };
}

export function buildNewsArticleJsonLd(article: ArticleDetail, strings: Strings) {
  const seo = resolveArticleSeo(article, strings);

  return {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: seo.title,
    description: seo.description,
    image: seo.image ? [seo.image.url] : undefined,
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
        url: absoluteUrl(strings["seo.publisher.logoUrl"]),
      },
    },
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": seo.canonical,
    },
    articleSection: article.category.name,
    inLanguage: "id-ID",
    isAccessibleForFree: true,
    keywords: seo.keywords.join(", ") || undefined,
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

export function buildDefaultSocialImage(strings: Strings): ArticleSeoImage {
  const url = strings["seo.defaultImageUrl"];
  return {
    url: absoluteUrl(url),
    width: 1200,
    height: 630,
    alt: strings["seo.site.name"],
  };
}

export function buildOrganizationJsonLd(strings: Strings) {
  const url = siteUrl();
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: strings["seo.publisher.name"],
    url,
    logo: {
      "@type": "ImageObject",
      url: absoluteUrl(strings["seo.publisher.logoUrl"]),
    },
    description: strings["seo.default.description"],
    inLanguage: "id-ID",
  };
}

export function buildWebSiteJsonLd(strings: Strings) {
  const url = siteUrl();
  const searchUrl = `${url}/cari?q={{search_term_string}}`;
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: strings["seo.site.name"],
    url,
    description: strings["seo.default.description"],
    inLanguage: "id-ID",
    publisher: {
      "@type": "Organization",
      name: strings["seo.publisher.name"],
      logo: {
        "@type": "ImageObject",
        url: absoluteUrl(strings["seo.publisher.logoUrl"]),
      },
    },
    potentialAction: {
      "@type": "SearchAction",
      target: searchUrl,
      "query-input": "required name={search_term_string}",
    },
  };
}
