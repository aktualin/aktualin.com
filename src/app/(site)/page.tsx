import { Suspense } from "react";
import type { Metadata } from "next";
import {
  getBreakingArticles,
  getCategorySections,
  getFeaturedTopics,
  getLatestArticles,
  getMostRead,
  getTopStories,
} from "@/lib/content";
import { getStrings } from "@/lib/settings";
import { buildDefaultSocialImage } from "@/lib/seo";
import { BreakingNewsBar } from "@/app/components/breaking-news-bar";
import { StoryCard, type StoryCardLabels } from "@/app/components/story-card";
import { SectionHeading } from "@/app/components/section-heading";
import { MostReadList } from "@/app/components/most-read-list";
import { TopicTeaser } from "@/app/components/topic-teaser";

export async function generateMetadata(): Promise<Metadata> {
  const strings = await getStrings();
  const defaultImage = buildDefaultSocialImage(strings);
  return {
    // The default title already carries the brand; `absolute` stops the
    // root template from appending it a second time.
    title: { absolute: strings["seo.default.title"] },
    description: strings["seo.default.description"],
    keywords: [strings["seo.defaultKeywords"]],
    alternates: { canonical: "/" },
    robots: {
      index: true,
      follow: true,
      googleBot: { index: true, follow: true, "max-image-preview": "large" },
    },
    openGraph: {
      title: strings["seo.default.title"],
      description: strings["seo.default.description"],
      url: "/",
      siteName: strings["seo.site.name"],
      locale: "id_ID",
      type: "website",
      images: [defaultImage],
    },
    twitter: {
      card: "summary_large_image",
      site: strings["seo.twitter.handle"],
      title: strings["seo.default.title"],
      description: strings["seo.default.description"],
      images: [defaultImage],
    },
  };
}

async function BreakingBar() {
  const breaking = await getBreakingArticles(5);
  return <BreakingNewsBar articles={breaking} />;
}

async function HeroSection() {
  const [top, latest, strings] = await Promise.all([
    getTopStories(1),
    getLatestArticles(4),
    getStrings(),
  ]);
  const lead = top[0] ?? null;
  const secondary = latest.filter((article) => article.slug !== lead?.slug).slice(0, 3);

  if (!lead) return null;

  const labels: StoryCardLabels = {
    live: strings["badge.live"],
    breaking: strings["badge.breaking"],
  };

  return (
    <section className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(18rem,1fr)]">
      <div className="lg:col-span-2">
        <StoryCard article={lead} labels={labels} variant="lead" priority />
      </div>
      <div className="flex flex-col gap-4 lg:border-l lg:border-line lg:pl-6">
        {secondary.map((article) => (
          <StoryCard
            key={article.id}
            article={article}
            labels={labels}
            variant="horizontal"
          />
        ))}
      </div>
    </section>
  );
}

async function MostReadSection() {
  const mostRead = await getMostRead(10);
  return <MostReadList articles={mostRead} />;
}

async function TopicsRow() {
  const [topics, strings] = await Promise.all([getFeaturedTopics(3), getStrings()]);
  if (topics.length === 0) return null;

  return (
    <section>
      <SectionHeading title={strings["section.featuredTopics"]} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {topics.map((topic) => (
          <TopicTeaser key={topic.slug} topic={topic} />
        ))}
      </div>
    </section>
  );
}

async function CategorySections() {
  const [sections, strings] = await Promise.all([getCategorySections(4, 4), getStrings()]);
  const labels: StoryCardLabels = {
    live: strings["badge.live"],
    breaking: strings["badge.breaking"],
  };

  return (
    <div className="flex flex-col gap-10">
      {sections.map((section) => {
        if (section.articles.length === 0) return null;
        const [first, ...rest] = section.articles;
        return (
          <section key={section.slug}>
            <SectionHeading title={section.name} href={`/${section.slug}`} />
            <div className="grid gap-6 lg:grid-cols-2">
              <StoryCard article={first} labels={labels} variant="standard" />
              <div className="flex flex-col gap-3">
                {rest.map((article) => (
                  <StoryCard
            key={article.id}
            article={article}
            labels={labels}
            variant="horizontal"
          />
                ))}
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}

export default function HomePage() {
  return (
    <>
      <Suspense fallback={null}>
        <BreakingBar />
      </Suspense>

      <main className="mx-auto max-w-7xl px-4 py-6">
        <Suspense fallback={<div className="h-80" />}>
          <HeroSection />
        </Suspense>

        <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_320px]">
          <div className="flex flex-col gap-10">
            <Suspense fallback={<div className="h-96" />}>
              <CategorySections />
            </Suspense>

            <Suspense fallback={<div className="h-80" />}>
              <TopicsRow />
            </Suspense>
          </div>

          <aside className="lg:border-l lg:border-line lg:pl-6">
            <div className="lg:sticky lg:top-32">
              <Suspense fallback={<div className="h-96" />}>
                <MostReadSection />
              </Suspense>
            </div>
          </aside>
        </div>
      </main>
    </>
  );
}
