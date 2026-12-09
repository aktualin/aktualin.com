import { Suspense } from "react";
import Image from "next/image";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getArticlesByTopic, getTopic, getTopicSlugs } from "@/lib/content";
import { getStrings } from "@/lib/settings";
import { StoryCard, type StoryCardLabels } from "@/app/components/story-card";

export async function generateStaticParams() {
  const slugs = await getTopicSlugs();
  // Cache Components rejects an empty list at build time; the sentinel
  // resolves to notFound() (see artikel/[slug] for the same pattern).
  if (slugs.length === 0) return [{ slug: "__belum-ada-topik__" }];
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: PageProps<"/topik/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const [topic, strings] = await Promise.all([getTopic(slug), getStrings()]);
  if (!topic) return { title: strings["topic.notFound"] };

  const url = `/topik/${topic.slug}`;
  const description = topic.description ?? topic.tagline ?? undefined;
  return {
    title: topic.name,
    description,
    alternates: { canonical: url },
    robots: { index: true, follow: true },
    openGraph: {
      title: topic.name,
      description,
      url,
      siteName: strings["seo.site.name"],
      locale: "id_ID",
      type: "website",
      images: topic.heroImageUrl ? [topic.heroImageUrl] : undefined,
    },
    twitter: {
      card: topic.heroImageUrl ? "summary_large_image" : "summary",
      site: strings["seo.twitter.handle"],
      title: topic.name,
      description,
      images: topic.heroImageUrl ? [topic.heroImageUrl] : undefined,
    },
  };
}

async function TopicContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [topic, strings] = await Promise.all([getTopic(slug), getStrings()]);
  if (!topic) notFound();

  const articles = await getArticlesByTopic(slug, 13);
  const [lead, ...rest] = articles;
  const labels: StoryCardLabels = {
    live: strings["badge.live"],
    breaking: strings["badge.breaking"],
  };

  return (
    <>
      <header
        className="relative overflow-hidden px-4 py-16 text-white sm:py-24"
        style={{ backgroundColor: topic.accentColor }}
      >
        {topic.heroImageUrl && (
          <Image
            src={topic.heroImageUrl}
            alt=""
            fill
            priority
            sizes="100vw"
            className="object-cover opacity-30"
          />
        )}
        <div className="relative mx-auto max-w-6xl">
          <p className="text-xs font-semibold tracking-wide text-white/75">
            {strings["topic.pageEyebrow"]}
          </p>
          <h1 className="headline mt-3 text-4xl sm:text-5xl">{topic.name}</h1>
          {topic.tagline && (
            <p className="article-prose mt-3 max-w-2xl text-xl text-white/90">{topic.tagline}</p>
          )}
          {topic.description && (
            <p className="mt-4 max-w-2xl text-sm leading-6 text-white/75">{topic.description}</p>
          )}
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-8">
        {articles.length === 0 ? (
          <p className="py-16 text-center text-ink-muted">{strings["empty.topic"]}</p>
        ) : (
          <>
            {lead && (
              <div className="border-b border-line pb-8">
                <StoryCard article={lead} labels={labels} variant="lead" priority />
              </div>
            )}
            <div className="mt-8 grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
              {rest.map((article) => (
                <StoryCard
                  key={article.id}
                  article={article}
                  labels={labels}
                  variant="standard"
                />
              ))}
            </div>
          </>
        )}
      </div>
    </>
  );
}

export default function TopicPage({ params }: PageProps<"/topik/[slug]">) {
  return (
    <main>
      <Suspense fallback={<div className="h-screen" />}>
        <TopicContent params={params} />
      </Suspense>
    </main>
  );
}
