import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import {
  getArticlesByCategory,
  getCategory,
  getCategorySlugs,
  getMostRead,
} from "@/lib/content";
import { getStrings } from "@/lib/settings";
import { buildDefaultSocialImage } from "@/lib/seo";
import { t } from "@/lib/strings";
import { StoryCard, type StoryCardLabels } from "@/app/components/story-card";
import { MostReadList } from "@/app/components/most-read-list";

export async function generateStaticParams() {
  const slugs = await getCategorySlugs();
  // Cache Components rejects an empty list at build time; the sentinel
  // resolves to notFound() (see artikel/[slug] for the same pattern).
  if (slugs.length === 0) return [{ category: "__belum-ada-kategori__" }];
  return slugs.map((category) => ({ category }));
}

export async function generateMetadata({
  params,
}: PageProps<"/[category]">): Promise<Metadata> {
  const { category } = await params;
  const [found, strings] = await Promise.all([getCategory(category), getStrings()]);
  if (!found) return { title: strings["article.categoryNotFound"] };

  const url = `/${found.slug}`;
  const description = found.description ?? undefined;
  const defaultImage = buildDefaultSocialImage(strings);
  return {
    title: found.name,
    description,
    keywords: [found.name],
    alternates: { canonical: url },
    robots: { index: true, follow: true },
    openGraph: {
      title: found.name,
      description,
      url,
      siteName: strings["seo.site.name"],
      locale: "id_ID",
      type: "website",
      images: [defaultImage],
    },
    twitter: {
      card: "summary",
      site: strings["seo.twitter.handle"],
      title: found.name,
      description,
      images: [defaultImage],
    },
  };
}

async function CategoryContent({
  params,
  searchParams,
}: {
  params: Promise<{ category: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const [{ category: slug }, { page: pageParam }] = await Promise.all([params, searchParams]);
  const page = Math.max(1, Number(Array.isArray(pageParam) ? pageParam[0] : pageParam) || 1);

  const [category, strings] = await Promise.all([getCategory(slug), getStrings()]);
  if (!category) notFound();

  const { items, totalPages, total } = await getArticlesByCategory(slug, page, 9);
  const labels: StoryCardLabels = {
    live: strings["badge.live"],
    breaking: strings["badge.breaking"],
  };

  return (
    <>
      <header className="border-b border-line-strong pb-5">
        {category.parent && (
          <Link
            href={`/${category.parent.slug}`}
            className="text-sm font-semibold text-brand hover:text-brand-dark"
          >
            ← {category.parent.name}
          </Link>
        )}
        <h1 className="headline mt-1 text-3xl sm:text-4xl">{category.name}</h1>
        <span className="section-rule mt-3" aria-hidden />
        {category.description && (
          <p className="article-prose mt-3 max-w-2xl text-lg text-ink-soft">{category.description}</p>
        )}
        {category.children.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-2">
            {category.children.map((child) => (
              <li key={child.slug}>
                <Link
                  href={`/${child.slug}`}
                  className="inline-block rounded-full border border-line-strong px-3 py-1 text-sm font-medium text-ink-soft transition-colors hover:border-ink hover:text-brand"
                >
                  {child.name}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </header>

      {items.length === 0 ? (
        <p className="py-16 text-center text-ink-muted">{strings["empty.category"]}</p>
      ) : (
        <div className="mt-6 grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((article, index) => (
            <StoryCard
              key={article.id}
              article={article}
              labels={labels}
              variant="standard"
              priority={index === 0 && page === 1}
            />
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <nav className="mt-10 flex items-center justify-center gap-2" aria-label="Halaman">
          {page > 1 && (
            <Link
              href={`/${slug}?page=${page - 1}`}
              className="rounded-lg border border-line-strong px-4 py-2 text-sm font-semibold transition-colors hover:border-ink"
            >
              {strings["pagination.prev"]}
            </Link>
          )}
          <span className="px-4 py-2 text-sm text-ink-muted">
            {t(strings, "pagination.summary", {
              page,
              total: totalPages,
              count: total,
            })}
          </span>
          {page < totalPages && (
            <Link
              href={`/${slug}?page=${page + 1}`}
              className="rounded-lg border border-line-strong px-4 py-2 text-sm font-semibold transition-colors hover:border-ink"
            >
              {strings["pagination.next"]}
            </Link>
          )}
        </nav>
      )}
    </>
  );
}

async function Sidebar() {
  const mostRead = await getMostRead(8);
  return <MostReadList articles={mostRead} />;
}

export default function CategoryPage({
  params,
  searchParams,
}: PageProps<"/[category]">) {
  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <div className="grid gap-10 lg:grid-cols-[1fr_320px]">
        <div>
          <Suspense fallback={<div className="h-96" />}>
            <CategoryContent params={params} searchParams={searchParams} />
          </Suspense>
        </div>
        <aside className="lg:border-l lg:border-line lg:pl-6">
          <Suspense fallback={<div className="h-96" />}>
            <Sidebar />
          </Suspense>
        </aside>
      </div>
    </main>
  );
}
