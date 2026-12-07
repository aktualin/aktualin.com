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
  type ArticleBlockView,
} from "@/lib/content";
import { formatDateTime, formatViews } from "@/lib/format";
import { StoryCard } from "@/app/components/story-card";
import { MostReadList } from "@/app/components/most-read-list";

export async function generateStaticParams() {
  const slugs = await getPublishedSlugs(50);
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: PageProps<"/artikel/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const article = await getArticle(slug);
  if (!article) return { title: "Artikel tidak ditemukan" };
  return {
    title: article.title,
    description: article.summary,
    openGraph: {
      title: article.title,
      description: article.summary,
      images: article.cover ? [article.cover.url] : undefined,
      type: "article",
    },
  };
}

function Block({ block }: { block: ArticleBlockView }) {
  switch (block.type) {
    case "HEADING":
      return <h2 className="headline mt-8 text-2xl">{block.text}</h2>;
    case "QUOTE":
      return (
        <blockquote className="my-6 border-l-4 border-brand pl-5">
          <p className="text-xl font-semibold leading-8 text-ink">{block.text}</p>
          {block.items[0] && (
            <cite className="mt-2 block text-sm not-italic text-ink-muted">— {block.items[0]}</cite>
          )}
        </blockquote>
      );
    case "LIST":
      return (
        <ul className="my-4 list-disc space-y-2 pl-6 text-lg leading-8 text-ink-soft">
          {block.items.map((item, index) => (
            <li key={index}>{item}</li>
          ))}
        </ul>
      );
    case "IMAGE":
      if (!block.image) return null;
      return (
        <figure className="my-6">
          <div className="relative aspect-[16/9] overflow-hidden rounded-lg">
            <Image
              src={block.image.url}
              alt={block.image.alt}
              fill
              sizes="(min-width: 768px) 720px, 100vw"
              className="object-cover"
            />
          </div>
          {(block.image.caption || block.image.credit) && (
            <figcaption className="mt-2 text-xs text-ink-muted">
              {block.image.caption}
              {block.image.credit && (
                <span className="ml-1 font-semibold">({block.image.credit})</span>
              )}
            </figcaption>
          )}
        </figure>
      );
    default:
      return <p className="my-4 text-lg leading-8 text-ink-soft">{block.text}</p>;
  }
}

const SHARE_TARGETS = ["Bagikan", "Facebook", "X", "WhatsApp", "Salin Tautan"];

async function ArticleBody({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const article = await getArticle(slug);
  if (!article) notFound();

  return (
    <article>
      <nav className="text-sm text-ink-muted">
        <Link href="/" className="hover:text-brand">
          Beranda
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
            <p className="font-bold">{article.author.name}</p>
            {article.author.title && <p className="text-ink-muted">{article.author.title}</p>}
          </div>
          <div className="ml-auto text-right text-xs text-ink-muted">
            <p>{formatDateTime(article.publishedAt)}</p>
            <p className="mt-0.5">
              {article.readMinutes} menit baca · {formatViews(article.views)} dibaca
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

      <ul className="mt-6 flex flex-wrap items-center gap-2">
        {SHARE_TARGETS.map((target, index) => (
          <li key={target}>
            <span
              className={`inline-block text-xs font-semibold ${
                index === 0
                  ? "text-ink-muted"
                  : "rounded-full border border-line-strong px-3 py-1 text-ink-soft transition-colors hover:border-ink hover:text-ink"
              }`}
            >
              {target}
            </span>
          </li>
        ))}
      </ul>

      <div className="article-prose mt-6 max-w-[42rem]">
        {article.blocks.map((block) => (
          <Block key={block.id} block={block} />
        ))}
      </div>

      {article.topics.length > 0 && (
        <div className="mt-8 flex flex-wrap items-center gap-2 border-t border-line pt-6">
          <span className="text-sm font-semibold text-ink-muted">Topik terkait</span>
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
    </article>
  );
}

async function RelatedSection({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const related = await getRelatedArticles(slug, 4);
  if (related.length === 0) return null;

  return (
    <section className="mt-12 border-t border-line-strong pt-6">
      <h2 className="headline mb-5 text-xl">
        Baca Juga
        <span className="section-rule mt-2" aria-hidden />
      </h2>
      <div className="grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
        {related.map((article) => (
          <StoryCard key={article.id} article={article} variant="compact" />
        ))}
      </div>
    </section>
  );
}

async function Sidebar() {
  const mostRead = await getMostRead(8);
  return <MostReadList articles={mostRead} />;
}

export default function ArticlePage({ params }: PageProps<"/artikel/[slug]">) {
  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <div className="grid gap-10 lg:grid-cols-[1fr_320px]">
        <div>
          <Suspense fallback={<div className="h-screen" />}>
            <ArticleBody params={params} />
          </Suspense>
          <Suspense fallback={null}>
            <RelatedSection params={params} />
          </Suspense>
        </div>
        <aside className="lg:border-l lg:border-line lg:pl-6">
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
