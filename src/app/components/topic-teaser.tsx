import Image from "next/image";
import Link from "next/link";
import type { TopicSummary } from "@/lib/content";
import { getStrings } from "@/lib/settings";

// The BBC "Future" / "Culture" style promo block: a bold, coloured teaser that
// sends readers to a topic index page.
export async function TopicTeaser({ topic }: { topic: TopicSummary }) {
  const strings = await getStrings();

  return (
    <Link
      href={`/topik/${topic.slug}`}
      className="group relative flex min-h-[260px] flex-col justify-end overflow-hidden rounded-xl p-5 text-white sm:min-h-[320px]"
      style={{ backgroundColor: topic.accentColor }}
    >
      {topic.heroImageUrl && (
        <Image
          src={topic.heroImageUrl}
          alt=""
          fill
          sizes="(min-width: 1024px) 400px, 100vw"
          className="object-cover opacity-45 transition-transform duration-500 group-hover:scale-105"
        />
      )}
      <div
        className="absolute inset-0"
        style={{
          background: `linear-gradient(to top, ${topic.accentColor} 10%, transparent 75%)`,
        }}
        aria-hidden
      />
      <div className="relative">
        <p className="text-xs font-semibold tracking-wide text-white/75">
          {strings["topic.eyebrow"]}
        </p>
        <h3 className="headline mt-1 text-2xl sm:text-3xl">{topic.name}</h3>
        {topic.tagline && <p className="mt-2 text-sm text-white/90">{topic.tagline}</p>}
        <span className="mt-4 inline-block text-sm font-semibold underline decoration-white/50 decoration-2 underline-offset-4 transition-colors group-hover:decoration-white">
          {strings["topic.explorePrefix"]} {topic.name}
        </span>
      </div>
    </Link>
  );
}
