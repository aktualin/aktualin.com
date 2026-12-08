import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { getOptionalUser } from "@/lib/auth/dal";
import { getStrings } from "@/lib/settings";
import {
  unifiedSearch,
  type UnifiedSearchFilters,
} from "@/lib/search/hybrid";

const formatOptions = [
  { value: "PHOTO", label: "Foto" },
  { value: "VIDEO", label: "Video" },
  { value: "INFOGRAPHIC", label: "Infografis" },
  { value: "COLUMN", label: "Kolom" },
] as const;

const timeRanges = [
  { value: "all", label: "Kapan saja" },
  { value: "24h", label: "24 jam terakhir" },
  { value: "7d", label: "7 hari terakhir" },
  { value: "30d", label: "30 hari terakhir" },
  { value: "365d", label: "1 tahun terakhir" },
] as const;

export async function generateMetadata(): Promise<Metadata> {
  const strings = await getStrings();
  return {
    title: strings["search.title"],
    description: strings["search.description"],
    alternates: { canonical: "/cari" },
    robots: { index: false, follow: false },
  };
}

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

function makeSearchUrl(params: SearchParams, page: number): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (Array.isArray(value)) {
      value.forEach((item) => query.append(key, item));
    } else if (value) {
      query.set(key, value);
    }
  }
  query.set("page", String(page));
  return `/cari?${query.toString()}`;
}

async function Results({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const query = first(params.q).trim();
  const page = Math.min(
    1000,
    Math.max(1, Math.trunc(Number(first(params.page)) || 1)),
  );
  const selectedFormats = formatOptions
    .map(({ value }) => value)
    .filter((format) =>
      (Array.isArray(params.format) ? params.format : [params.format]).includes(
        format,
      ),
    );
  const sortBy =
    first(params.sort) === "newest" ? "newest" : "relevance";
  const requestedContentType = first(params.contentType);
  const contentType =
    requestedContentType === "article" || requestedContentType === "research"
      ? requestedContentType
      : "all";
  const category = first(params.category);
  const timeRange =
    timeRanges.find(({ value }) => value === first(params.time))?.value ??
    "all";
  const filters: UnifiedSearchFilters = {
    page,
    limit: 20,
    sortBy,
    contentType,
    formats: selectedFormats,
    ...(category ? { category } : {}),
    ...(timeRange !== "all"
      ? { dateRange: timeRange }
      : {}),
  };
  const [user, categories, strings] = await Promise.all([
    query ? getOptionalUser() : Promise.resolve(null),
    prisma.category.findMany({
      where: { isActive: true },
      orderBy: [{ order: "asc" }, { name: "asc" }],
      select: { name: true, parent: { select: { name: true } } },
    }),
    getStrings(),
  ]);
  const results = query
    ? await unifiedSearch(query, { ...filters, userId: user?.id ?? null })
    : { items: [], total: 0 };
  const categoryOptions = [
    ...new Map(
      categories.map((item) => [
        item.name,
        item.parent ? `${item.parent.name} / ${item.name}` : item.name,
      ]),
    ),
  ];
  const totalPages = Math.ceil(results.total / 20);
  const dateFormatter = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <>
      <form action="/cari" className="mt-7 flex max-w-3xl gap-2">
        <label className="sr-only" htmlFor="search-query">
          Kata kunci pencarian
        </label>
        <input
          id="search-query"
          name="q"
          type="search"
          defaultValue={query}
          placeholder="Cari berita dan riset"
          className="min-w-0 flex-1 border border-ink/25 bg-white px-4 py-3 text-base outline-none focus:border-ink"
        />
        <button
          type="submit"
          className="bg-ink px-5 py-3 text-sm font-bold text-white hover:bg-ink/85"
        >
          Cari
        </button>
      </form>

      <div className="mt-8 border-t border-ink/20 pt-6">
        {query ? (
          <p className="mb-5 text-sm text-ink-muted">
            {results.total} hasil untuk{" "}
            <span className="font-bold text-ink">“{query}”</span>
          </p>
        ) : (
          <p className="mb-5 text-sm text-ink-muted">
            {strings["search.prompt"]}
          </p>
        )}

        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_17rem]">
          <section aria-label="Hasil pencarian" className="min-w-0">
            {results.items.length > 0 ? (
              <>
                <ol className="divide-y divide-ink/15 border-y border-ink/15">
                  {results.items.map((item) => (
                    <li key={`${item.type}-${item.id}`} className="py-5">
                      <article className="grid gap-4 sm:grid-cols-[17rem_minmax(0,1fr)]">
                        <Link
                          href={item.url}
                          className="relative block aspect-video overflow-hidden bg-surface-soft"
                          aria-label={item.title}
                        >
                          <Image
                            src={item.thumbnailUrl}
                            alt={item.thumbnailAlt}
                            fill
                            sizes="(max-width: 640px) 100vw, 272px"
                            className="object-cover"
                          />
                        </Link>
                        <div className="flex min-w-0 flex-col items-start">
                          <p className="text-xs font-bold uppercase tracking-wide text-accent">
                            {item.category}
                            {item.format !== "STANDARD" ? (
                              <span className="font-medium text-ink-muted">
                                {" "}
                                ·{" "}
                                {
                                  formatOptions.find(
                                    ({ value }) => value === item.format,
                                  )?.label
                                }
                              </span>
                            ) : null}
                            {item.type === "research" ? (
                              <span className="font-medium text-ink-muted">
                                {" "}
                                · Riset
                              </span>
                            ) : null}
                          </p>
                          <Link
                            href={item.url}
                            className="mt-2 text-xl font-bold leading-snug text-ink hover:underline sm:text-2xl"
                          >
                            {item.title}
                          </Link>
                          <p className="mt-2 line-clamp-3 text-sm leading-6 text-ink-soft">
                            {item.summary}
                          </p>
                          <p className="mt-auto pt-3 text-xs text-ink-muted">
                            {item.author}
                            {item.publishedAt
                              ? ` · ${dateFormatter.format(new Date(item.publishedAt))}`
                              : ""}
                          </p>
                        </div>
                      </article>
                    </li>
                  ))}
                </ol>

                {totalPages > 1 ? (
                  <nav
                    aria-label="Halaman hasil pencarian"
                    className="flex items-center justify-between py-6"
                  >
                    {page > 1 ? (
                      <Link
                        href={makeSearchUrl(params, page - 1)}
                        className="font-bold text-ink underline underline-offset-4"
                      >
                        Hasil sebelumnya
                      </Link>
                    ) : (
                      <span />
                    )}
                    <span className="text-sm text-ink-muted">
                      Halaman {page} dari {totalPages}
                    </span>
                    {page < totalPages ? (
                      <Link
                        href={makeSearchUrl(params, page + 1)}
                        className="font-bold text-ink underline underline-offset-4"
                      >
                        Hasil berikutnya
                      </Link>
                    ) : (
                      <span />
                    )}
                  </nav>
                ) : null}
              </>
            ) : query ? (
              <p className="border-y border-ink/15 py-8 text-ink-soft">
                {strings["search.noResults"]} “{query}”.{" "}
                {strings["search.retry"]}
              </p>
            ) : null}
          </section>

          <aside className="order-first border-b border-ink/15 pb-6 lg:order-last lg:border-b-0 lg:border-l lg:pb-0 lg:pl-6">
            <form action="/cari" className="space-y-6">
              <input type="hidden" name="q" value={query} />
              <h2 className="text-lg font-bold text-ink">Filter pencarian</h2>

              <fieldset>
                <legend className="mb-2 text-sm font-bold text-ink">
                  Urutkan
                </legend>
                <label className="flex items-center gap-2 py-1.5 text-sm text-ink-soft">
                  <input
                    type="radio"
                    name="sort"
                    value="relevance"
                    defaultChecked={sortBy === "relevance"}
                    className="accent-ink"
                  />
                  Paling relevan
                </label>
                <label className="flex items-center gap-2 py-1.5 text-sm text-ink-soft">
                  <input
                    type="radio"
                    name="sort"
                    value="newest"
                    defaultChecked={sortBy === "newest"}
                    className="accent-ink"
                  />
                  Terbaru
                </label>
              </fieldset>

              <div>
                <label
                  htmlFor="content-type"
                  className="mb-2 block text-sm font-bold text-ink"
                >
                  Jenis konten
                </label>
                <select
                  id="content-type"
                  name="contentType"
                  defaultValue={contentType}
                  className="w-full border border-ink/25 bg-white px-3 py-2.5 text-sm"
                >
                  <option value="all">Semua konten</option>
                  <option value="article">Berita</option>
                  <option value="research">Riset</option>
                </select>
              </div>

              <fieldset>
                <legend className="mb-2 text-sm font-bold text-ink">
                  Format
                </legend>
                {formatOptions.map((option) => (
                  <label
                    key={option.value}
                    className="flex items-center gap-2 py-1.5 text-sm text-ink-soft"
                  >
                    <input
                      type="checkbox"
                      name="format"
                      value={option.value}
                      defaultChecked={selectedFormats.includes(option.value)}
                      className="accent-ink"
                    />
                    {option.label}
                  </label>
                ))}
              </fieldset>

              <div>
                <label
                  htmlFor="category"
                  className="mb-2 block text-sm font-bold text-ink"
                >
                  Kanal
                </label>
                <select
                  id="category"
                  name="category"
                  defaultValue={category}
                  className="w-full border border-ink/25 bg-white px-3 py-2.5 text-sm"
                >
                  <option value="">Semua kanal</option>
                  {categoryOptions.map(([name, label]) => (
                    <option key={name} value={name}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="time-range"
                  className="mb-2 block text-sm font-bold text-ink"
                >
                  Periode
                </label>
                <select
                  id="time-range"
                  name="time"
                  defaultValue={timeRange}
                  className="w-full border border-ink/25 bg-white px-3 py-2.5 text-sm"
                >
                  {timeRanges.map((range) => (
                    <option key={range.value} value={range.value}>
                      {range.label}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                className="w-full bg-ink px-4 py-3 text-sm font-bold text-white hover:bg-ink/85"
              >
                Terapkan filter
              </button>
            </form>
          </aside>
        </div>
      </div>
    </>
  );
}

function SearchFallback() {
  return (
    <p className="mt-6 border-t border-ink/15 py-6 text-sm text-ink-muted">
      Memuat hasil pencarian…
    </p>
  );
}

export default function SearchPage(props: PageProps<"/cari">) {
  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="headline text-3xl sm:text-4xl">Pencarian</h1>
      <span className="section-rule mt-3" aria-hidden />
      <Suspense fallback={<SearchFallback />}>
        <Results searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}
