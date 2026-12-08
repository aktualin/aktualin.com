import type { Metadata } from "next";
import type { ArticleDetail } from "@/lib/content";
import type { Strings } from "@/lib/strings";
import { slugify } from "@/lib/admin/slug";
import { deriveKeywords, parseKeywords, SEO_LIMITS, truncateText } from "@/lib/seo-text";

export const SITE_CONFIG = {
  name: "Aktualin",
  publisherName: "Aktualin",
  url: "https://aktualin.com",
  locale: "id_ID",
  language: "id",
  logoUrl: "/logo.png",
} as const;

// The official domain is the only valid canonical origin. A staging or
// deployment env can be used for previewing assets, but it must not leak into
// production metadata or JSON-LD.
export function siteUrl(): string {
  return SITE_CONFIG.url;
}

export function absoluteUrl(path: string): string {
  return new URL(path, siteUrl()).toString();
}

export function authorSlug(name: string): string {
  return slugify(name) || "penulis";
}

function officialCanonical(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || (url.hostname !== "aktualin.com" && url.hostname !== "www.aktualin.com")) {
      return null;
    }
    return `${SITE_CONFIG.url}${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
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
  if (!asset) {
    return {
      ...FALLBACK_OG_IMAGE,
      url: absoluteUrl(FALLBACK_OG_IMAGE.url),
    };
  }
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
  const canonicalOverride = officialCanonical((article.canonicalUrl ?? "").trim() || null);
  const canonical = canonicalOverride ?? absoluteUrl(`/artikel/${article.slug}`);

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
      siteName: SITE_CONFIG.name,
      locale: SITE_CONFIG.locale,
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
  const slug = authorSlug(article.author.name);

  return {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: article.title,
    description: seo.description,
    image: seo.image ? [seo.image.url] : undefined,
    datePublished: article.publishedAt,
    dateModified: article.updatedAt,
    author: {
      "@type": "Person",
      name: article.author.name,
      url: absoluteUrl(`/penulis/${slug}`),
    },
    publisher: {
      "@type": "Organization",
      name: SITE_CONFIG.publisherName,
      url: SITE_CONFIG.url,
      logo: {
        "@type": "ImageObject",
        url: absoluteUrl(SITE_CONFIG.logoUrl),
        width: 512,
        height: 512,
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
    name: SITE_CONFIG.publisherName,
    url,
    logo: {
      "@type": "ImageObject",
      url: absoluteUrl(SITE_CONFIG.logoUrl),
      width: 512,
      height: 512,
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
    name: SITE_CONFIG.name,
    url,
    description: strings["seo.default.description"],
    inLanguage: "id-ID",
    publisher: {
      "@type": "Organization",
      name: SITE_CONFIG.publisherName,
      logo: {
        "@type": "ImageObject",
        url: absoluteUrl(SITE_CONFIG.logoUrl),
      },
    },
    potentialAction: {
      "@type": "SearchAction",
      target: searchUrl,
      "query-input": "required name={search_term_string}",
    },
  };
}
