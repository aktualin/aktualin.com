import { revalidateTag, updateTag } from "next/cache";

// The tag vocabulary the read layer applies (see src/lib/content.ts). Keeping
// the strings in one place means a typo fails at compile time instead of
// silently invalidating nothing.
export const tags = {
  articles: "articles",
  article: (idOrSlug: string) => `article:${idOrSlug}`,
  categories: "categories",
  topics: "topics",
  strings: "strings",
  links: "links",
  linksFor: (placement: string) => `links:${placement}`,
  media: "media",
  pages: "pages",
  page: (idOrSlug: string) => `page:${idOrSlug}`,
  researches: "researches",
  research: (idOrSlug: string) => `research:${idOrSlug}`,
} as const;

export interface ArticleIdentity {
  id?: string | null;
  slug?: string | null;
}

function articleTags(article: ArticleIdentity): string[] {
  const list: string[] = [tags.articles];
  if (article.id) list.push(tags.article(article.id));
  if (article.slug) list.push(tags.article(article.slug));
  return list;
}

// Two flavours on purpose. A Server Action must call updateTag (immediate
// expiry, read-your-own-writes) and a Route Handler must call revalidateTag
// (stale-while-revalidate). The framework rejects the wrong pairing at runtime,
// so they are separate exports rather than one function with a mode flag.

export function invalidateArticle(article: ArticleIdentity) {
  for (const tag of articleTags(article)) revalidateTag(tag, "max");
}

export function invalidateTaxonomy() {
  revalidateTag(tags.categories, "max");
  revalidateTag(tags.topics, "max");
}

export function invalidateSettings() {
  revalidateTag(tags.strings, "max");
  revalidateTag(tags.links, "max");
}

export function invalidateMedia() {
  revalidateTag(tags.media, "max");
  // Covers, avatars and topic heroes are media reads, so article and taxonomy
  // entries that embed them go stale too.
  revalidateTag(tags.articles, "max");
  revalidateTag(tags.categories, "max");
  revalidateTag(tags.topics, "max");
}

export function refreshArticle(article: ArticleIdentity) {
  for (const tag of articleTags(article)) updateTag(tag);
}

export function refreshTaxonomy() {
  updateTag(tags.categories);
  updateTag(tags.topics);
}

// A user's name and byline show on article cards and detail pages, so an author
// edit must drop the article caches too.
export function refreshArticles() {
  updateTag(tags.articles);
}

export function refreshSettings() {
  updateTag(tags.strings);
  updateTag(tags.links);
}

export function refreshPage(page: { id?: string | null; slug?: string | null }) {
  updateTag(tags.pages);
  if (page.id) updateTag(tags.page(page.id));
  if (page.slug) updateTag(tags.page(page.slug));
}

export function refreshMedia() {
  updateTag(tags.media);
  updateTag(tags.articles);
  updateTag(tags.categories);
  updateTag(tags.topics);
}

export function refreshResearch(research: { id?: string | null; slug?: string | null }) {
  updateTag(tags.researches);
  if (research.id) updateTag(tags.research(research.id));
  if (research.slug) updateTag(tags.research(research.slug));
}
