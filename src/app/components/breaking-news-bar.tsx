import Link from "next/link";
import type { ArticleCard } from "@/lib/content";
import { getStrings } from "@/lib/settings";

export async function BreakingNewsBar({ articles }: { articles: ArticleCard[] }) {
  if (articles.length === 0) return null;

  const strings = await getStrings();

  return (
    <div className="bg-brand text-white">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4">
        <span className="flex shrink-0 items-center gap-2 py-2.5 text-xs font-bold">
          <span aria-hidden className="inline-block h-2 w-2 animate-pulse rounded-full bg-white" />
          {strings["badge.breaking"]}
        </span>
        <span aria-hidden className="h-4 w-px bg-white/40" />
        <ul className="flex flex-1 items-center gap-6 overflow-x-auto py-2.5 text-sm font-medium [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {articles.map((article) => (
            <li key={article.id} className="shrink-0">
              <Link href={`/artikel/${article.slug}`} className="hover:underline">
                {article.title}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
