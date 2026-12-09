import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import {
  getArticle,
  getMostRead,
  getPublishedSlugs,
  getRelatedArticles,
} from "@/lib/content";
import { compileArticleBody } from "@/lib/markdown/render";
import { formatDateTime, formatViews } from "@/lib/format";
import { getLinkGroups, getStrings } from "@/lib/settings";
import { buildBreadcrumbJsonLd, buildNewsArticleJsonLd, buildArticleMetadata } from "@/lib/seo";
import { StoryCard, type StoryCardLabels } from "@/app/components/story-card";
import { ArticleContent } from "@/app/components/article-content";
import { MostReadList } from "@/app/components/most-read-list";
import { ShareRow } from "@/app/components/share-row";
import { ShareRail } from "@/app/components/share-rail";
import { authorSlug } from "@/lib/seo";

export const instant = false;

export async function generateStaticParams() {
  const slugs = await getPublishedSlugs(50);
  // Cache Components rejects an empty generateStaticParams at build time.
  // Before the first story is published (e.g. a fresh newsroom where Fase 6
  // drafts are still in review) fall back to a sentinel slug that resolves
  // to notFound() above — the route stays buildable with zero articles.
  if (slugs.length === 0) return [{ slug: "__belum-ada-artikel__" }];
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: PageProps<"/artikel/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const [article, strings] = await Promise.all([getArticle(slug), getStrings()]);
  if (!article) {
    return {
      title: strings["article.notFound"],
      robots: { index: false, follow: false },
    };
  }

  // Editor overrides (SEO title/description/keywords/canonical/social image)
  // fall back to the headline, summary and topic-derived keywords when unset.
  return buildArticleMetadata(article, strings);
}

async function ArticleBody({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [article, strings, shareGroups] = await Promise.all([
    getArticle(slug),
    getStrings(),
    getLinkGroups("SHARE"),
  ]);
  if (!article) notFound();

  const shareItems = shareGroups.flatMap((group) => group.items);
  // Share intents must carry the absolute canonical URL, not whatever host the
  // reader happens to be on. NEXT_PUBLIC_SITE_URL is the source of truth; the
  // official domain is the fallback when it is not configured.
  const shareOrigin = (process.env.NEXT_PUBLIC_SITE_URL || "https://aktualin.com").replace(/\/+$/, "");
  const pageUrl = `${shareOrigin}/artikel/${article.slug}`;
  const tree = await compileArticleBody(article.id, article.content);

  const newsArticleJsonLd = buildNewsArticleJsonLd(article, strings);
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: strings["nav.home"], path: "/" },
    { name: article.category.name, path: `/${article.category.slug}` },
    { name: article.title, path: `/artikel/${article.slug}` },
  ]);

  return (
    <article>
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(newsArticleJsonLd) }}
      />
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <nav className="text-sm text-ink-muted">
        <Link href="/" className="hover:text-brand">
          {strings["nav.home"]}
        </Link>
        <span className="mx-2" aria-hidden>
          ›
        </span>
        <Link href={`/${article.category.slug}`} className="font-semibold hover:text-brand">
          {article.category.name}
        </Link>
      </nav>

      <header className="mt-4">
        {article.kicker && (
          <p className="text-sm font-semibold text-brand">{article.kicker}</p>
        )}
        <h1 className="headline mt-2 text-3xl sm:text-4xl lg:text-[2.75rem]">{article.title}</h1>
        <p className="article-prose mt-4 text-xl leading-8 text-ink-soft">{article.summary}</p>

        <div className="mt-5 flex flex-wrap items-center gap-3 border-y border-line py-4">
          {article.author.avatarUrl && (
            <Image
              src={article.author.avatarUrl}
              alt={article.author.name}
              width={44}
              height={44}
              className="rounded-full"
            />
          )}
          <div className="text-sm">
            <Link
              href={`/penulis/${authorSlug(article.author.name)}`}
              className="font-bold hover:text-brand"
            >
              {article.author.name}
            </Link>
            {article.author.title && <p className="text-ink-muted">{article.author.title}</p>}
          </div>
          <div className="ml-auto text-right text-xs text-ink-muted">
            <p>{formatDateTime(article.publishedAt)}</p>
            <p className="mt-0.5">
              {article.readMinutes} {strings["article.readMinutes"]} ·{" "}
              {formatViews(article.views)} {strings["article.views"]}
            </p>
          </div>
        </div>
      </header>

      {article.cover && (
        <figure className="mt-6">
          <div className="relative aspect-[16/9] overflow-hidden rounded-xl">
            <Image
              src={article.cover.url}
              alt={article.cover.alt}
              fill
              priority
              sizes="(min-width: 1024px) 720px, 100vw"
              className="object-cover"
            />
          </div>
          {(article.coverCaption || article.coverCredit) && (
            <figcaption className="mt-2 text-xs text-ink-muted">
              {article.coverCaption}
              {article.coverCredit && (
                <span className="ml-1 font-semibold">({article.coverCredit})</span>
              )}
            </figcaption>
          )}
        </figure>
      )}

      <div className="mt-6 flex gap-5">
        <ShareRail title={article.title} items={shareItems} pageUrl={pageUrl} />
        <div className="min-w-0 flex-1">
          <ShareRow
            heading={strings["section.share"]}
            title={article.title}
            items={shareItems}
            pageUrl={pageUrl}
          />

          <div className="article-prose mt-6 max-w-[42rem]">
            <ArticleContent tree={tree} videoTitle={strings["article.videoTitle"]} />
          </div>

          {article.topics.length > 0 && (
            <div className="mt-8 flex flex-wrap items-center gap-2 border-t border-line pt-6">
              <span className="text-sm font-semibold text-ink-muted">
                {strings["section.relatedTopics"]}
              </span>
              {article.topics.map((topic) => (
                <Link
                  key={topic.slug}
                  href={`/topik/${topic.slug}`}
                  className="inline-block rounded-full border border-line-strong px-3 py-1 text-sm font-medium text-ink-soft transition-colors hover:border-ink hover:text-brand"
                >
                  {topic.name}
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

async function RelatedSection({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [related, strings] = await Promise.all([getRelatedArticles(slug, 4), getStrings()]);
  if (related.length === 0) return null;

  const labels: StoryCardLabels = {
    live: strings["badge.live"],
    breaking: strings["badge.breaking"],
  };

  return (
    <section className="mt-12 border-t border-line-strong pt-6">
      <h2 className="headline mb-5 text-xl">
        {strings["section.readAlso"]}
        <span className="section-rule mt-2" aria-hidden />
      </h2>
      <div className="grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
        {related.map((article) => (
          <StoryCard key={article.id} article={article} labels={labels} variant="compact" />
        ))}
      </div>
    </section>
  );
}

async function Sidebar() {
  const mostRead = await getMostRead(8);
  return <MostReadList articles={mostRead} />;
}

export default async function ArticlePage({ params }: PageProps<"/artikel/[slug]">) {
  const { slug } = await params;
  const article = await getArticle(slug);
  if (!article) notFound();

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0">
          <Suspense fallback={<div className="h-screen" />}>
            <ArticleBody params={params} />
          </Suspense>
          <Suspense fallback={null}>
            <RelatedSection params={params} />
          </Suspense>
        </div>
        <aside className="min-w-0 lg:border-l lg:border-line lg:pl-6">
          <div className="lg:sticky lg:top-32">
            <Suspense fallback={<div className="h-96" />}>
              <Sidebar />
            </Suspense>
          </div>
        </aside>
      </div>
    </main>
  );
}
