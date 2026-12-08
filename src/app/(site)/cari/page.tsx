import { Suspense } from "react";
import type { Metadata } from "next";
import { searchArticles } from "@/lib/content";
import { getStrings } from "@/lib/settings";
import { StoryCard, type StoryCardLabels } from "@/app/components/story-card";

export async function generateMetadata(): Promise<Metadata> {
  const strings = await getStrings();
  return {
    title: strings["search.title"],
    description: strings["search.description"],
    alternates: { canonical: "/cari" },
    // Search result pages are query views, not content — keep them out of
    // the index and hand crawlers the canonical entry points instead.
    robots: { index: false, follow: false },
  };
}

async function Results({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { q } = await searchParams;
  const query = (Array.isArray(q) ? q[0] : q ?? "").trim();
  const strings = await getStrings();

  if (!query) {
    return (
      <p className="py-16 text-center text-ink-muted">{strings["search.prompt"]}</p>
    );
  }

  const results = await searchArticles(query, 30);
  const labels: StoryCardLabels = {
    live: strings["badge.live"],
    breaking: strings["badge.breaking"],
  };

  return (
    <>
      <p className="mt-2 text-ink-muted">
        {results.length > 0
          ? `${results.length} ${strings["search.resultsSuffix"]} `
          : `${strings["search.noResults"]} `}
        <span className="font-bold text-ink">“{query}”</span>
      </p>

      {results.length > 0 && (
        <div className="mt-6 grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {results.map((article) => (
            <StoryCard key={article.id} article={article} labels={labels} variant="standard" />
          ))}
        </div>
      )}

      {results.length === 0 && (
        <p className="mt-6 text-ink-soft">{strings["search.retry"]}</p>
      )}
    </>
  );
}

export default async function SearchPage({ searchParams }: PageProps<"/cari">) {
  const strings = await getStrings();

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="headline text-3xl sm:text-4xl">{strings["search.title"]}</h1>
      <span className="section-rule mt-3" aria-hidden />
      <Suspense fallback={<p className="mt-6 text-ink-muted">{strings["search.loading"]}</p>}>
        <Results searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
