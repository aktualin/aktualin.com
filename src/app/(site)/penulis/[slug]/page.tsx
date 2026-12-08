import Image from "next/image";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getArticlesByAuthor, getAuthorProfile } from "@/lib/content";
import { absoluteUrl, SITE_CONFIG } from "@/lib/seo";
import { StoryCard, type StoryCardLabels } from "@/app/components/story-card";
import { getStrings } from "@/lib/settings";

export async function generateMetadata({
  params,
}: PageProps<"/penulis/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const author = await getAuthorProfile(slug);
  if (!author) return { title: "Penulis tidak ditemukan", robots: { index: false, follow: false } };

  const canonical = absoluteUrl(`/penulis/${slug}`);
  return {
    title: author.name,
    description: author.bio ?? `Profil dan liputan ${author.name} di ${SITE_CONFIG.name}.`,
    alternates: { canonical },
    robots: { index: true, follow: true },
    openGraph: {
      title: author.name,
      description: author.bio ?? undefined,
      url: canonical,
      siteName: SITE_CONFIG.name,
      locale: SITE_CONFIG.locale,
      type: "profile",
      images: author.avatarUrl ? [{ url: author.avatarUrl }] : undefined,
    },
  };
}

export default async function AuthorPage({
  params,
}: PageProps<"/penulis/[slug]">) {
  const { slug } = await params;
  const [author, strings] = await Promise.all([getAuthorProfile(slug), getStrings()]);
  if (!author) notFound();

  const articles = await getArticlesByAuthor(author.name, 12);
  const labels: StoryCardLabels = {
    live: strings["badge.live"],
    breaking: strings["badge.breaking"],
  };

  const profileJsonLd = {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    mainEntity: {
      "@type": "Person",
      name: author.name,
      jobTitle: author.title ?? undefined,
      description: author.bio ?? undefined,
      image: author.avatarUrl ?? undefined,
      url: absoluteUrl(`/penulis/${slug}`),
    },
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(profileJsonLd) }}
      />
      <header className="flex flex-col items-start gap-5 border-b border-line-strong pb-6 sm:flex-row">
        {author.avatarUrl && (
          <Image
            src={author.avatarUrl}
            alt={author.name}
            width={96}
            height={96}
            className="rounded-full"
          />
        )}
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-brand">Penulis</p>
          <h1 className="headline mt-1 text-3xl sm:text-4xl">{author.name}</h1>
          {author.title && <p className="mt-2 font-semibold text-ink-soft">{author.title}</p>}
          {author.bio && <p className="mt-3 max-w-2xl leading-7 text-ink-muted">{author.bio}</p>}
        </div>
      </header>

      <section className="mt-8">
        <h2 className="headline text-xl">Liputan terbaru</h2>
        {articles.length === 0 ? (
          <p className="mt-5 text-sm text-ink-muted">Belum ada liputan terbit.</p>
        ) : (
          <div className="mt-5 grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {articles.map((article) => (
              <StoryCard key={article.id} article={article} labels={labels} variant="standard" />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
