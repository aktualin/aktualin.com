import { cacheLife, cacheTag } from "next/cache";
import { tags } from "@/lib/revalidate";
import { prisma } from "@/lib/prisma";
import { formatRelative } from "@/lib/format";
import { authorSlug } from "@/lib/seo";

// Every read the public site performs goes through this module. Pages call
// these functions directly (they run on the server); the handlers under
// src/app/api expose the same data over HTTP for the admin panel and any other
// client. Nothing here is hardcoded — it all comes from Postgres via Prisma.

export interface ArticleCard {
  id: string;
  slug: string;
  title: string;
  kicker: string | null;
  summary: string;
  isBreaking: boolean;
  isLive: boolean;
  readMinutes: number;
  views: number;
  publishedAt: string;
  publishedLabel: string;
  category: { slug: string; name: string };
  author: { name: string; title: string | null; slug: string };
  cover: { url: string; alt: string } | null;
}

export interface ArticleDetail extends ArticleCard {
  // Markdown body. Rendered by <ArticleContent> through the Markdown pipeline.
  content: string;
  gallery: { id: string; url: string; alt: string; caption: string | null; credit: string | null }[];
  topics: { slug: string; name: string }[];
  author: { name: string; title: string | null; bio: string | null; avatarUrl: string | null; slug: string };
  coverCaption: string | null;
  coverCredit: string | null;
  coverWidth: number | null;
  coverHeight: number | null;
  updatedAt: string;
  seoTitle: string | null;
  seoDescription: string | null;
  seoKeywords: string | null;
  canonicalUrl: string | null;
  noIndex: boolean;
  socialImage: { url: string; alt: string; width: number | null; height: number | null } | null;
}

export interface NavigationItem {
  slug: string;
  name: string;
  description: string | null;
  children: { slug: string; name: string }[];
  // Latest headlines for this section, shown inside the mega menu. A dropdown
  // without them is just a styled list of links; the headlines are the reason
  // the panel is worth opening.
  featured: ArticleCard[];
}

export interface TopicSummary {
  slug: string;
  name: string;
  tagline: string | null;
  description: string | null;
  heroImageUrl: string | null;
  accentColor: string;
}

export interface AuthorProfile {
  name: string;
  title: string | null;
  bio: string | null;
  avatarUrl: string | null;
  slug: string;
}

const publishedWhere = () => ({
  status: "PUBLISHED" as const,
  publishedAt: { not: null, lte: new Date() },
  deletedAt: null,
});

const cardSelect = {
  id: true,
  slug: true,
  title: true,
  kicker: true,
  summary: true,
  isBreaking: true,
  isLive: true,
  readMinutes: true,
  views: true,
  publishedAt: true,
  category: { select: { slug: true, name: true } },
  author: { select: { name: true, title: true } },
  cover: { select: { url: true, alt: true } },
} as const;

type CardRow = {
  id: string;
  slug: string;
  title: string;
  kicker: string | null;
  summary: string;
  isBreaking: boolean;
  isLive: boolean;
  readMinutes: number;
  views: number;
  publishedAt: Date | null;
  category: { slug: string; name: string };
  author: { name: string; title: string | null };
  cover: { url: string; alt: string } | null;
};

function toCard(row: CardRow, now: number): ArticleCard {
  const publishedAt = (row.publishedAt ?? new Date()).toISOString();
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    kicker: row.kicker,
    summary: row.summary,
    isBreaking: row.isBreaking,
    isLive: row.isLive,
    readMinutes: row.readMinutes,
    views: row.views,
    publishedAt,
    publishedLabel: formatRelative(publishedAt, now),
    category: row.category,
    author: {
      ...row.author,
      slug: authorSlug(row.author.name),
    },
    cover: row.cover,
  };
}

export async function getNavigation(): Promise<NavigationItem[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(tags.categories, tags.articles);

  const categories = await prisma.category.findMany({
    where: { isActive: true, parentId: null },
    orderBy: { order: "asc" },
    select: {
      slug: true,
      name: true,
      description: true,
      children: {
        where: { isActive: true },
        orderBy: { order: "asc" },
        select: { slug: true, name: true },
      },
      articles: {
        where: publishedWhere(),
        orderBy: { publishedAt: "desc" },
        take: 3,
        select: cardSelect,
      },
    },
  });

  const now = Date.now();
  return categories.map(({ articles, ...category }) => ({
    ...category,
    featured: articles.map((row) => toCard(row, now)),
  }));
}

export async function getFeaturedTopics(limit = 3): Promise<TopicSummary[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(tags.topics);

  const rows = await prisma.topic.findMany({
    where: { isFeatured: true },
    orderBy: { order: "asc" },
    take: limit,
    select: {
      slug: true,
      name: true,
      tagline: true,
      description: true,
      accentColor: true,
      heroImage: { select: { url: true } },
    },
  });

  return rows.map(({ heroImage, ...topic }) => ({
    ...topic,
    heroImageUrl: heroImage?.url ?? null,
  }));
}

export async function getAllTopics(): Promise<TopicSummary[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(tags.topics);

  const rows = await prisma.topic.findMany({
    orderBy: { order: "asc" },
    select: {
      slug: true,
      name: true,
      tagline: true,
      description: true,
      accentColor: true,
      heroImage: { select: { url: true } },
    },
  });

  return rows.map(({ heroImage, ...topic }) => ({
    ...topic,
    heroImageUrl: heroImage?.url ?? null,
  }));
}

export async function getBreakingArticles(limit = 3): Promise<ArticleCard[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(tags.articles);

  const rows = await prisma.article.findMany({
    where: { ...publishedWhere(), isBreaking: true },
    orderBy: { publishedAt: "desc" },
    take: limit,
    select: cardSelect,
  });

  const now = Date.now();
  return rows.map((row) => toCard(row, now));
}

export async function getTopStories(limit = 6): Promise<ArticleCard[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(tags.articles);

  const rows = await prisma.article.findMany({
    where: { ...publishedWhere(), isFeatured: true },
    orderBy: { publishedAt: "desc" },
    take: limit,
    select: cardSelect,
  });

  const now = Date.now();
  return rows.map((row) => toCard(row, now));
}

export async function getLatestArticles(limit = 8, skip = 0): Promise<ArticleCard[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(tags.articles);

  const rows = await prisma.article.findMany({
    where: publishedWhere(),
    orderBy: { publishedAt: "desc" },
    take: limit,
    skip,
    select: cardSelect,
  });

  const now = Date.now();
  return rows.map((row) => toCard(row, now));
}

export async function getMostRead(limit = 10): Promise<ArticleCard[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(tags.articles);

  const rows = await prisma.article.findMany({
    where: publishedWhere(),
    orderBy: [{ views: "desc" }, { publishedAt: "desc" }],
    take: limit,
    select: cardSelect,
  });

  const now = Date.now();
  return rows.map((row) => toCard(row, now));
}

export interface CategorySection {
  slug: string;
  name: string;
  description: string | null;
  articles: ArticleCard[];
}

export async function getCategorySections(
  categoryLimit = 4,
  articlesPerCategory = 4,
): Promise<CategorySection[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(tags.articles, tags.categories);

  const categories = await prisma.category.findMany({
    where: { isActive: true, parentId: null },
    orderBy: { order: "asc" },
    take: categoryLimit,
    select: {
      slug: true,
      name: true,
      description: true,
      articles: {
        where: publishedWhere(),
        orderBy: { publishedAt: "desc" },
        take: articlesPerCategory,
        select: cardSelect,
      },
    },
  });

  const now = Date.now();
  return categories.map((category) => ({
    slug: category.slug,
    name: category.name,
    description: category.description,
    articles: category.articles.map((row) => toCard(row, now)),
  }));
}

export async function getCategory(slug: string) {
  "use cache";
  cacheLife("hours");
  cacheTag(tags.categories);

  return prisma.category.findUnique({
    where: { slug },
    select: {
      slug: true,
      name: true,
      description: true,
      parent: { select: { slug: true, name: true } },
      children: {
        where: { isActive: true },
        orderBy: { order: "asc" },
        select: { slug: true, name: true },
      },
    },
  });
}

export interface PagedArticles {
  items: ArticleCard[];
  total: number;
  page: number;
  perPage: number;
  totalPages: number;
}

export async function getArticlesByCategory(
  slug: string,
  page = 1,
  perPage = 9,
): Promise<PagedArticles> {
  "use cache";
  cacheLife("minutes");
  cacheTag(tags.articles, tags.categories);

  // Include a parent category's sub-sections, so /olahraga also lists
  // everything filed under Sepak Bola and Bulu Tangkis.
  const category = await prisma.category.findUnique({
    where: { slug },
    select: { id: true, children: { select: { id: true } } },
  });

  if (!category) {
    return { items: [], total: 0, page, perPage, totalPages: 0 };
  }

  const categoryIds = [category.id, ...category.children.map((child) => child.id)];
  const where = { ...publishedWhere(), categoryId: { in: categoryIds } };

  const [rows, total] = await Promise.all([
    prisma.article.findMany({
      where,
      orderBy: { publishedAt: "desc" },
      skip: (page - 1) * perPage,
      take: perPage,
      select: cardSelect,
    }),
    prisma.article.count({ where }),
  ]);

  const now = Date.now();
  return {
    items: rows.map((row) => toCard(row, now)),
    total,
    page,
    perPage,
    totalPages: Math.ceil(total / perPage),
  };
}

export async function getArticle(slug: string): Promise<ArticleDetail | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag(tags.articles);

  const row = await prisma.article.findFirst({
    where: { slug, ...publishedWhere() },
    select: {
      ...cardSelect,
      content: true,
      updatedAt: true,
      seoTitle: true,
      seoDescription: true,
      seoKeywords: true,
      canonicalUrl: true,
      noIndex: true,
      socialImage: { select: { url: true, alt: true, width: true, height: true } },
      cover: {
        select: { url: true, alt: true, caption: true, credit: true, width: true, height: true },
      },
      author: {
        select: {
          name: true,
          title: true,
          bio: true,
          avatar: { select: { url: true } },
        },
      },
      topics: { orderBy: { order: "asc" }, select: { slug: true, name: true } },
      media: {
        where: { role: "GALLERY" },
        orderBy: { sortOrder: "asc" },
        select: {
          caption: true,
          credit: true,
          media: { select: { id: true, url: true, alt: true, caption: true, credit: true } },
        },
      },
    },
  });

  if (!row) return null;

  // getArticle is keyed by slug, but writes know the id; tag both so either
  // kind of invalidation reaches this entry.
  cacheTag(tags.article(row.id), tags.article(slug));

  const { content, media, updatedAt, ...rest } = row;
  const card = toCard(rest, Date.now());

  return {
    ...card,
    content,
    updatedAt: updatedAt.toISOString(),
    socialImage: row.socialImage ?? null,
    seoTitle: row.seoTitle ?? null,
    seoDescription: row.seoDescription ?? null,
    seoKeywords: row.seoKeywords ?? null,
    canonicalUrl: row.canonicalUrl ?? null,
    noIndex: row.noIndex,
    author: {
      name: row.author.name,
      title: row.author.title,
      bio: row.author.bio,
      avatarUrl: row.author.avatar?.url ?? null,
      slug: authorSlug(row.author.name),
    },
    coverCaption: row.cover?.caption ?? null,
    coverCredit: row.cover?.credit ?? null,
    coverWidth: row.cover?.width ?? null,
    coverHeight: row.cover?.height ?? null,
    gallery: media.map(({ caption, credit, media: asset }) => ({
      id: asset.id,
      url: asset.url,
      alt: asset.alt,
      caption: caption ?? asset.caption,
      credit: credit ?? asset.credit,
    })),
    topics: row.topics,
  };
}

export async function getRelatedArticles(slug: string, limit = 4): Promise<ArticleCard[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(tags.articles);

  const article = await prisma.article.findUnique({
    where: { slug },
    select: { id: true, categoryId: true, topics: { select: { id: true } } },
  });

  if (!article) return [];

  cacheTag(tags.article(slug));
  const topicIds = article.topics.map((topic) => topic.id);
  const rows = await prisma.article.findMany({
    where: {
      ...publishedWhere(),
      id: { not: article.id },
      OR: [
        { categoryId: article.categoryId },
        ...(topicIds.length ? [{ topics: { some: { id: { in: topicIds } } } }] : []),
      ],
    },
    orderBy: { publishedAt: "desc" },
    take: limit,
    select: cardSelect,
  });

  const now = Date.now();
  return rows.map((row) => toCard(row, now));
}

export async function getTopic(slug: string): Promise<TopicSummary | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(tags.topics);

  const row = await prisma.topic.findUnique({
    where: { slug },
    select: {
      slug: true,
      name: true,
      tagline: true,
      description: true,
      accentColor: true,
      heroImage: { select: { url: true } },
    },
  });

  if (!row) return null;
  const { heroImage, ...topic } = row;
  return { ...topic, heroImageUrl: heroImage?.url ?? null };
}

export async function getArticlesByTopic(slug: string, limit = 12): Promise<ArticleCard[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(tags.articles, tags.topics);

  const rows = await prisma.article.findMany({
    where: { ...publishedWhere(), topics: { some: { slug } } },
    orderBy: { publishedAt: "desc" },
    take: limit,
    select: cardSelect,
  });

  const now = Date.now();
  return rows.map((row) => toCard(row, now));
}

export async function searchArticles(query: string, limit = 20): Promise<ArticleCard[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(tags.articles);

  const term = query.trim();
  if (term.length < 2) return [];

  const rows = await prisma.article.findMany({
    where: {
      ...publishedWhere(),
      OR: [
        { title: { contains: term, mode: "insensitive" } },
        { summary: { contains: term, mode: "insensitive" } },
        { kicker: { contains: term, mode: "insensitive" } },
        { contentText: { contains: term, mode: "insensitive" } },
        { topics: { some: { name: { contains: term, mode: "insensitive" } } } },
      ],
    },
    orderBy: [{ publishedAt: "desc" }],
    take: limit,
    select: cardSelect,
  });

  const now = Date.now();
  return rows.map((row) => toCard(row, now));
}

export async function getPublishedSlugs(limit = 100) {
  "use cache";
  cacheLife("hours");
  cacheTag(tags.articles);

  const rows = await prisma.article.findMany({
    where: publishedWhere(),
    orderBy: { publishedAt: "desc" },
    take: limit,
    select: { slug: true },
  });

  return rows.map((row) => row.slug);
}

export async function getAuthorSlugs(): Promise<string[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(tags.articles);

  const rows = await prisma.user.findMany({
    where: {
      isActive: true,
      role: { not: "CUSTOMER" },
      articles: {
        some: {
          ...publishedWhere(),
          noIndex: false,
        },
      },
    },
    select: { name: true },
  });

  return [...new Set(rows.map((row) => authorSlug(row.name)))];
}

export async function getAuthorProfile(slug: string): Promise<AuthorProfile | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(tags.articles);

  const rows = await prisma.user.findMany({
    where: {
      isActive: true,
      role: { not: "CUSTOMER" },
    },
    select: {
      name: true,
      title: true,
      bio: true,
      avatar: { select: { url: true } },
    },
  });

  const row = rows.find((candidate) => authorSlug(candidate.name) === slug);
  if (!row) return null;

  return {
    name: row.name,
    title: row.title,
    bio: row.bio,
    avatarUrl: row.avatar?.url ?? null,
    slug,
  };
}

export async function getArticlesByAuthor(name: string, limit = 12): Promise<ArticleCard[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(tags.articles);

  const rows = await prisma.article.findMany({
    where: {
      ...publishedWhere(),
      noIndex: false,
      author: { name },
    },
    orderBy: { publishedAt: "desc" },
    take: limit,
    select: cardSelect,
  });

  return rows.map((row) => toCard(row, Date.now()));
}

export interface PageDetail {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  content: string;
  updatedAt: string;
}

// Footer pages ("Tentang Kami", "Kebijakan Privasi", …). Drafts are invisible
// to readers, exactly like articles.
export async function getPage(slug: string): Promise<PageDetail | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(tags.pages, tags.page(slug));

  const row = await prisma.page.findFirst({
    where: { slug, status: "PUBLISHED" },
    select: {
      id: true,
      slug: true,
      title: true,
      summary: true,
      content: true,
      updatedAt: true,
    },
  });

  if (!row) return null;

  // getPage is keyed by slug, but writes know the id; tag both so either kind
  // of invalidation reaches this entry.
  cacheTag(tags.page(row.id));

  return { ...row, updatedAt: row.updatedAt.toISOString() };
}

export async function getPageSlugs() {
  "use cache";
  cacheLife("hours");
  cacheTag(tags.pages);

  const rows = await prisma.page.findMany({
    where: { status: "PUBLISHED" },
    select: { slug: true, updatedAt: true },
  });

  return rows;
}

// For sitemap.ts — needs lastmod per article, not just the slug.
export async function getSitemapArticles(limit = 50000) {
  "use cache";
  cacheLife("hours");
  cacheTag(tags.articles);

  const rows = await prisma.article.findMany({
    where: { ...publishedWhere(), noIndex: false },
    orderBy: { publishedAt: "desc" },
    take: limit,
    select: { slug: true, publishedAt: true, updatedAt: true },
  });

  return rows.map((row) => ({
    slug: row.slug,
    publishedAt: (row.publishedAt ?? row.updatedAt).toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }));
}

// For news-sitemap.xml/route.ts — Google News only wants the last 48h and
// needs the title alongside the slug, which getPublishedSlugs doesn't carry.
export async function getNewsSitemapArticles(hours = 48, limit = 1000) {
  const since = new Date(Date.now() - hours * 60 * 60 * 1000);
  const rows = await prisma.article.findMany({
    where: { ...publishedWhere(), publishedAt: { gte: since }, noIndex: false },
    orderBy: { publishedAt: "desc" },
    take: limit,
    select: { slug: true, title: true, publishedAt: true },
  });

  return rows.map((row) => ({
    slug: row.slug,
    title: row.title,
    publishedAt: (row.publishedAt ?? new Date()).toISOString(),
  }));
}

export async function getCategorySlugs() {
  "use cache";
  cacheLife("hours");
  cacheTag(tags.categories);

  const rows = await prisma.category.findMany({
    where: { isActive: true },
    select: { slug: true },
  });

  return rows.map((row) => row.slug);
}

export async function getTopicSlugs() {
  "use cache";
  cacheLife("hours");
  cacheTag(tags.topics);

  const rows = await prisma.topic.findMany({ select: { slug: true } });
  return rows.map((row) => row.slug);
}
