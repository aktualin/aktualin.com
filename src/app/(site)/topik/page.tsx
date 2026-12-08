import { Suspense } from "react";
import type { Metadata } from "next";
import { getAllTopics } from "@/lib/content";
import { getStrings } from "@/lib/settings";
import { buildDefaultSocialImage } from "@/lib/seo";
import { TopicTeaser } from "@/app/components/topic-teaser";

export async function generateMetadata(): Promise<Metadata> {
  const strings = await getStrings();
  const defaultImage = buildDefaultSocialImage(strings);
  return {
    title: strings["topic.index.title"],
    description: strings["topic.index.metaDescription"],
    keywords: [strings["topic.index.title"]],
    alternates: { canonical: "/topik" },
    robots: { index: true, follow: true },
    openGraph: {
      title: strings["topic.index.title"],
      description: strings["topic.index.metaDescription"],
      url: "/topik",
      siteName: strings["seo.site.name"],
      locale: "id_ID",
      type: "website",
      images: [defaultImage],
    },
    twitter: {
      card: "summary",
      site: strings["seo.twitter.handle"],
      title: strings["topic.index.title"],
      description: strings["topic.index.metaDescription"],
      images: [defaultImage],
    },
  };
}

async function TopicIndex() {
  const [topics, strings] = await Promise.all([getAllTopics(), getStrings()]);

  if (topics.length === 0) {
    return <p className="py-16 text-center text-ink-muted">{strings["empty.topics"]}</p>;
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {topics.map((topic) => (
        <TopicTeaser key={topic.slug} topic={topic} />
      ))}
    </div>
  );
}

export default async function TopicsPage() {
  const strings = await getStrings();

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <header className="border-b border-line-strong pb-5">
        <p className="text-xs font-semibold tracking-wide text-brand">
          {strings["topic.index.eyebrow"]}
        </p>
        <h1 className="headline mt-1 text-3xl sm:text-4xl">{strings["topic.index.title"]}</h1>
        <span className="section-rule mt-3" aria-hidden />
        <p className="article-prose mt-3 max-w-2xl text-lg text-ink-soft">
          {strings["topic.index.description"]}
        </p>
      </header>

      <div className="mt-8">
        <Suspense fallback={<div className="h-96" />}>
          <TopicIndex />
        </Suspense>
      </div>
    </main>
  );
}
