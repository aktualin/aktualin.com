import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getPage, getPageSlugs } from "@/lib/content";
import { compilePageBody } from "@/lib/markdown/render";
import { getStrings } from "@/lib/settings";
import { formatDateTime } from "@/lib/format";
import { ArticleContent } from "@/app/components/article-content";

export async function generateStaticParams() {
  const rows = await getPageSlugs();
  // Cache Components rejects an empty list at build time; the sentinel
  // resolves to notFound() (see artikel/[slug] for the same pattern).
  if (rows.length === 0) return [{ slug: "__belum-ada-halaman__" }];
  return rows.map((row) => ({ slug: row.slug }));
}

export async function generateMetadata({
  params,
}: PageProps<"/halaman/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const [page, strings] = await Promise.all([getPage(slug), getStrings()]);
  if (!page) return { title: strings["article.notFound"] };

  const url = `/halaman/${page.slug}`;
  const description = page.summary ?? undefined;
  return {
    title: page.title,
    description,
    alternates: { canonical: url },
    robots: { index: true, follow: true },
    openGraph: {
      title: page.title,
      description,
      url,
      siteName: strings["seo.site.name"],
      locale: "id_ID",
      type: "website",
    },
    twitter: {
      card: "summary",
      site: strings["seo.twitter.handle"],
      title: page.title,
      description,
    },
  };
}

async function PageBody({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [page, strings] = await Promise.all([getPage(slug), getStrings()]);
  if (!page) notFound();

  const tree = await compilePageBody(page.id, page.content);

  return (
    <article>
      <nav className="text-sm text-ink-muted">
        <Link href="/" className="hover:text-brand">
          {strings["nav.home"]}
        </Link>
        <span className="mx-2" aria-hidden>
          ›
        </span>
        <span className="font-semibold text-ink-soft">{page.title}</span>
      </nav>

      <header className="mt-4 border-b border-line-strong pb-5">
        <h1 className="headline text-3xl sm:text-4xl">{page.title}</h1>
        <span className="section-rule mt-3" aria-hidden />
        {page.summary && (
          <p className="article-prose mt-4 max-w-2xl text-xl leading-8 text-ink-soft">
            {page.summary}
          </p>
        )}
        <p className="mt-3 text-xs text-ink-muted">
          Diperbarui {formatDateTime(page.updatedAt)}
        </p>
      </header>

      <div className="article-prose mt-6 max-w-[42rem]">
        <ArticleContent tree={tree} videoTitle={strings["article.videoTitle"]} />
      </div>
    </article>
  );
}

export default function StaticPage({ params }: PageProps<"/halaman/[slug]">) {
  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <div className="max-w-3xl">
        <Suspense fallback={<div className="h-screen" />}>
          <PageBody params={params} />
        </Suspense>
      </div>
    </main>
  );
}
