import { cacheLife } from "next/cache";
import { prisma } from "@/lib/prisma";
import { formatRelative } from "@/lib/format";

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
  author: { name: string; title: string | null };
  cover: { url: string; alt: string } | null;
}

export interface ArticleBlockView {
  id: string;
  type: "PARAGRAPH" | "HEADING" | "QUOTE" | "LIST" | "IMAGE";
  text: string | null;
  items: string[];
  image: { url: string; alt: string; caption: string | null; credit: string | null } | null;
}

export interface ArticleDetail extends ArticleCard {
  blocks: ArticleBlockView[];
  gallery: { id: string; url: string; alt: string; caption: string | null; credit: string | null }[];
  topics: { slug: string; name: string }[];
  author: { name: string; title: string | null; bio: string | null; avatarUrl: string | null };
  coverCaption: string | null;
  coverCredit: string | null;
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

const publishedWhere = () => ({
  status: "PUBLISHED" as const,
  publishedAt: { not: null, lte: new Date() },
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
  images: {
    where: { isCover: true },
    take: 1,
    select: { url: true, alt: true },
  },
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
  images: { url: string; alt: string }[];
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
    author: row.author,
    cover: row.images[0] ?? null,
  };
}

export async function getNavigation(): Promise<NavigationItem[]> {
  "use cache";
  cacheLife("hours");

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

  return prisma.topic.findMany({
    where: { isFeatured: true },
    orderBy: { order: "asc" },
    take: limit,
    select: {
      slug: true,
      name: true,
      tagline: true,
      description: true,
      heroImageUrl: true,
      accentColor: true,
    },
  });
}

export async function getAllTopics(): Promise<TopicSummary[]> {
  "use cache";
  cacheLife("hours");

  return prisma.topic.findMany({
    orderBy: { order: "asc" },
    select: {
      slug: true,
      name: true,
      tagline: true,
      description: true,
      heroImageUrl: true,
      accentColor: true,
    },
  });
}

export async function getBreakingArticles(limit = 3): Promise<ArticleCard[]> {
  "use cache";
  cacheLife("minutes");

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

  const row = await prisma.article.findFirst({
    where: { slug, ...publishedWhere() },
    select: {
      ...cardSelect,
      author: { select: { name: true, title: true, bio: true, avatarUrl: true } },
      topics: { orderBy: { order: "asc" }, select: { slug: true, name: true } },
      images: {
        orderBy: { sortOrder: "asc" },
        select: {
          id: true,
          url: true,
          alt: true,
          caption: true,
          credit: true,
          isCover: true,
        },
      },
      blocks: {
        orderBy: { sortOrder: "asc" },
        select: {
          id: true,
          type: true,
          text: true,
          items: true,
          image: { select: { url: true, alt: true, caption: true, credit: true } },
        },
      },
    },
  });

  if (!row) return null;

  const cover = row.images.find((image) => image.isCover) ?? null;
  const card = toCard({ ...row, images: cover ? [{ url: cover.url, alt: cover.alt }] : [] }, Date.now());

  return {
    ...card,
    author: row.author,
    coverCaption: cover?.caption ?? null,
    coverCredit: cover?.credit ?? null,
    gallery: row.images
      .filter((image) => !image.isCover)
      .map(({ id, url, alt, caption, credit }) => ({ id, url, alt, caption, credit })),
    topics: row.topics,
    blocks: row.blocks.map((block) => ({
      id: block.id,
      type: block.type,
      text: block.text,
      items: block.items,
      image: block.image,
    })),
  };
}

export async function getRelatedArticles(slug: string, limit = 4): Promise<ArticleCard[]> {
  "use cache";
  cacheLife("minutes");

  const article = await prisma.article.findUnique({
    where: { slug },
    select: { id: true, categoryId: true, topics: { select: { id: true } } },
  });

  if (!article) return [];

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

export async function getTopic(slug: string) {
  "use cache";
  cacheLife("hours");

  return prisma.topic.findUnique({
    where: { slug },
    select: {
      slug: true,
      name: true,
      tagline: true,
      description: true,
      heroImageUrl: true,
      accentColor: true,
    },
  });
}

export async function getArticlesByTopic(slug: string, limit = 12): Promise<ArticleCard[]> {
  "use cache";
  cacheLife("minutes");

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

  const term = query.trim();
  if (term.length < 2) return [];

  const rows = await prisma.article.findMany({
    where: {
      ...publishedWhere(),
      OR: [
        { title: { contains: term, mode: "insensitive" } },
        { summary: { contains: term, mode: "insensitive" } },
        { kicker: { contains: term, mode: "insensitive" } },
        { blocks: { some: { text: { contains: term, mode: "insensitive" } } } },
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

  const rows = await prisma.article.findMany({
    where: publishedWhere(),
    orderBy: { publishedAt: "desc" },
    take: limit,
    select: { slug: true },
  });

  return rows.map((row) => row.slug);
}

export async function getCategorySlugs() {
  "use cache";
  cacheLife("hours");

  const rows = await prisma.category.findMany({
    where: { isActive: true },
    select: { slug: true },
  });

  return rows.map((row) => row.slug);
}

export async function getTopicSlugs() {
  "use cache";
  cacheLife("hours");

  const rows = await prisma.topic.findMany({ select: { slug: true } });
  return rows.map((row) => row.slug);
}
