import Link from "next/link";
import type { ArticleCard } from "@/lib/content";

export function MostReadList({ articles }: { articles: ArticleCard[] }) {
  if (articles.length === 0) return null;

  return (
    <section>
      <div className="mb-4 border-b-2 border-ink pb-2">
        <h2 className="headline pl-3 text-xl sm:text-2xl">
          <span className="relative inline-flex items-center">
            <span className="absolute -left-3 top-0 h-full w-1 bg-brand" aria-hidden />
            Terpopuler
          </span>
        </h2>
      </div>
      <ol className="flex flex-col">
        {articles.map((article, index) => (
          <li key={article.id} className="flex items-start gap-3 border-b border-line py-3">
            <span className="w-8 shrink-0 text-3xl font-bold leading-none text-line-strong">
              {index + 1}
            </span>
            <h3 className="headline text-base">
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
