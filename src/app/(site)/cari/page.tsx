import { Suspense } from "react";
import type { Metadata } from "next";
import { searchArticles } from "@/lib/content";
import { StoryCard } from "@/app/components/story-card";

export const metadata: Metadata = {
  title: "Pencarian",
  description: "Cari berita dan artikel di Aktualin.",
};

async function Results({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { q } = await searchParams;
  const query = (Array.isArray(q) ? q[0] : q ?? "").trim();

  if (!query) {
    return (
      <p className="py-16 text-center text-ink-muted">
        Masukkan kata kunci untuk mulai mencari.
      </p>
    );
  }

  const results = await searchArticles(query, 30);

  return (
    <>
      <p className="mt-2 text-ink-muted">
        {results.length > 0
          ? `${results.length} hasil untuk `
          : "Tidak ada hasil untuk "}
        <span className="font-bold text-ink">“{query}”</span>
      </p>

      {results.length > 0 && (
        <div className="mt-6 grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {results.map((article) => (
            <StoryCard key={article.id} article={article} variant="standard" />
          ))}
        </div>
      )}

      {results.length === 0 && (
        <p className="mt-6 text-ink-soft">
          Coba kata kunci lain, atau periksa ejaannya.
        </p>
      )}
    </>
  );
}

export default function SearchPage({ searchParams }: PageProps<"/cari">) {
  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="headline text-3xl sm:text-4xl">Pencarian</h1>
      <span className="section-rule mt-3" aria-hidden />
      <Suspense fallback={<p className="mt-6 text-ink-muted">Memuat hasil…</p>}>
        <Results searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
