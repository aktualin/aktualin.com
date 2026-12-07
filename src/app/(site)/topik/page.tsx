import { Suspense } from "react";
import type { Metadata } from "next";
import { getAllTopics } from "@/lib/content";
import { TopicTeaser } from "@/app/components/topic-teaser";

export const metadata: Metadata = {
  title: "Topik",
  description: "Jelajahi topik pilihan dan liputan mendalam Aktualin.",
};

async function TopicIndex() {
  const topics = await getAllTopics();

  if (topics.length === 0) {
    return <p className="py-16 text-center text-ink-muted">Belum ada topik.</p>;
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {topics.map((topic) => (
        <TopicTeaser key={topic.slug} topic={topic} />
      ))}
    </div>
  );
}

export default function TopicsPage() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <header className="border-b border-line-strong pb-5">
        <p className="text-xs font-semibold tracking-wide text-brand">Jelajahi</p>
        <h1 className="headline mt-1 text-3xl sm:text-4xl">Topik</h1>
        <span className="section-rule mt-3" aria-hidden />
        <p className="article-prose mt-3 max-w-2xl text-lg text-ink-soft">
          Kumpulan liputan mendalam, terkurasi per isu.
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
