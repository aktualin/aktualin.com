import Link from "next/link";
import type { ArticleCard } from "@/lib/content";

export function BreakingNewsBar({ articles }: { articles: ArticleCard[] }) {
  if (articles.length === 0) return null;

  return (
    <div className="border-b border-line bg-brand text-white">
      <div className="mx-auto flex max-w-6xl items-stretch gap-3 px-4">
        <span className="flex shrink-0 items-center py-2 text-xs font-black uppercase tracking-widest">
          Breaking
        </span>
        <span aria-hidden className="my-2 w-px bg-white/40" />
        <ul className="flex flex-1 items-center gap-6 overflow-x-auto py-2 text-sm font-semibold [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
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
