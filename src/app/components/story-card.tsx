import Image from "next/image";
import Link from "next/link";
import type { ArticleCard } from "@/lib/content";

type Variant = "lead" | "standard" | "horizontal" | "compact" | "text";

const TITLE_SIZES: Record<Variant, string> = {
  lead: "text-2xl sm:text-3xl lg:text-[2rem]",
  standard: "text-lg sm:text-xl",
  horizontal: "text-base sm:text-lg",
  compact: "text-base",
  text: "text-base",
};

function MetaRow({ article }: { article: ArticleCard }) {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted">
      {article.isLive && (
        <span className="inline-flex items-center gap-1 font-bold uppercase tracking-wide text-brand">
          <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-brand" />
          Live
        </span>
      )}
      <span>{article.publishedLabel}</span>
      <span aria-hidden className="text-line-strong">
        |
      </span>
      <Link
        href={`/${article.category.slug}`}
        className="font-semibold text-ink-soft hover:text-brand"
      >
        {article.category.name}
      </Link>
    </div>
  );
}

export function StoryCard({
  article,
  variant = "standard",
  priority = false,
}: {
  article: ArticleCard;
  variant?: Variant;
  priority?: boolean;
}) {
  const href = `/artikel/${article.slug}`;

  if (variant === "text") {
    return (
      <article className="border-t border-line pt-3">
        {article.kicker && (
          <p className="text-[0.7rem] font-bold uppercase tracking-wide text-brand">
            {article.kicker}
          </p>
        )}
        <h3 className={`headline mt-1 ${TITLE_SIZES.text}`}>
          <Link href={href} className="story-link">
            {article.title}
          </Link>
        </h3>
        <MetaRow article={article} />
      </article>
    );
  }

  if (variant === "horizontal") {
    return (
      <article className="flex gap-3 border-t border-line pt-3">
        <div className="min-w-0 flex-1">
          <h3 className={`headline ${TITLE_SIZES.horizontal}`}>
            <Link href={href} className="story-link">
              {article.title}
            </Link>
          </h3>
          <MetaRow article={article} />
        </div>
        {article.cover && (
          <Link href={href} className="relative block h-16 w-24 shrink-0 overflow-hidden sm:h-20 sm:w-32">
            <Image
              src={article.cover.url}
              alt={article.cover.alt}
              fill
              sizes="128px"
              className="object-cover"
            />
          </Link>
        )}
      </article>
    );
  }

  const imageSizes =
    variant === "lead"
      ? "(min-width: 1024px) 640px, 100vw"
      : "(min-width: 1024px) 320px, (min-width: 640px) 50vw, 100vw";

  return (
    <article className="group flex flex-col">
      {article.cover && (
        <Link href={href} className="relative mb-3 block aspect-[16/9] overflow-hidden">
          <Image
            src={article.cover.url}
            alt={article.cover.alt}
            fill
            priority={priority}
            sizes={imageSizes}
            className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
          {article.isBreaking && (
            <span className="absolute left-0 top-0 bg-brand px-2 py-1 text-xs font-bold uppercase tracking-wide text-white">
              Breaking
            </span>
          )}
        </Link>
      )}
      {article.kicker && (
        <p className="text-[0.7rem] font-bold uppercase tracking-wide text-brand">
          {article.kicker}
        </p>
      )}
      <h3 className={`headline mt-1 ${TITLE_SIZES[variant]}`}>
        <Link href={href} className="story-link">
          {article.title}
        </Link>
      </h3>
      {(variant === "lead" || variant === "standard") && (
        <p className="mt-2 line-clamp-3 text-sm leading-6 text-ink-soft">{article.summary}</p>
      )}
      <MetaRow article={article} />
    </article>
  );
}
