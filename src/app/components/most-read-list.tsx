import Link from "next/link";
import type { ArticleCard } from "@/lib/content";
import { getStrings } from "@/lib/settings";

export async function MostReadList({ articles }: { articles: ArticleCard[] }) {
  if (articles.length === 0) return null;

  const strings = await getStrings();

  return (
    <section>
      <div className="mb-5">
        <h2 className="headline text-xl sm:text-2xl">{strings["section.mostRead"]}</h2>
        <span className="section-rule mt-2" aria-hidden />
      </div>
      <ol className="flex flex-col">
        {articles.map((article, index) => (
          <li
            key={article.id}
            className="flex items-baseline gap-3 border-b border-line py-3 last:border-0"
          >
            <span className="w-6 shrink-0 font-serif text-xl font-semibold leading-none text-brand">
              {index + 1}
            </span>
            <h3 className="headline text-[0.95rem] leading-snug">
              <Link href={`/artikel/${article.slug}`} className="story-link">
                {article.title}
              </Link>
            </h3>
          </li>
        ))}
      </ol>
    </section>
  );
}
