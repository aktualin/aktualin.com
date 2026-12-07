import Image from "next/image";
import Link from "next/link";
import type { ArticleCard } from "@/lib/content";

type Variant = "lead" | "standard" | "horizontal" | "compact" | "text";

const TITLE_SIZES: Record<Variant, string> = {
  lead: "text-3xl sm:text-4xl lg:text-[2.6rem]",
  standard: "text-lg sm:text-xl",
  horizontal: "text-base sm:text-lg",
  compact: "text-base",
  text: "text-base",
};

// Labels are passed in rather than fetched: StoryCard is shared with the
// client-side mega menu, so it cannot call the server-only settings reader.
export interface StoryCardLabels {
  live: string;
  breaking: string;
}

function MetaRow({ article, labels }: { article: ArticleCard; labels: StoryCardLabels }) {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted">
      {article.isLive && (
        <span className="inline-flex items-center gap-1 font-semibold text-brand">
          <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-brand" />
          {labels.live}
        </span>
      )}
      <Link
        href={`/${article.category.slug}`}
        className="font-semibold text-brand transition-colors hover:text-brand-dark"
      >
        {article.category.name}
      </Link>
      <span aria-hidden className="inline-block h-1 w-1 rounded-full bg-line-strong" />
      <span>{article.publishedLabel}</span>
    </div>
  );
}

const KICKER_CLASS = "text-xs font-semibold text-brand";

export function StoryCard({
  article,
  labels,
  variant = "standard",
  priority = false,
}: {
  article: ArticleCard;
  labels: StoryCardLabels;
  variant?: Variant;
  priority?: boolean;
}) {
  const href = `/artikel/${article.slug}`;

  if (variant === "text") {
    return (
      <article className="border-t border-line pt-3">
        {article.kicker && <p className={KICKER_CLASS}>{article.kicker}</p>}
        <h3 className={`headline mt-1 ${TITLE_SIZES.text}`}>
          <Link href={href} className="story-link">
            {article.title}
          </Link>
        </h3>
        <MetaRow article={article} labels={labels} />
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
          <MetaRow article={article} labels={labels} />
        </div>
        {article.cover && (
          <Link href={href} className="relative block h-16 w-24 shrink-0 overflow-hidden rounded-lg sm:h-20 sm:w-32">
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
        <Link href={href} className="relative mb-3 block aspect-[16/9] overflow-hidden rounded-lg">
          <Image
            src={article.cover.url}
            alt={article.cover.alt}
            fill
            priority={priority}
            sizes={imageSizes}
            className="object-cover transition-transform duration-500 group-hover:scale-[1.04]"
          />
          {article.isBreaking && (
            <span className="absolute left-2 top-2 rounded bg-brand px-2 py-0.5 text-[0.7rem] font-semibold text-white">
              {labels.breaking}
            </span>
          )}
        </Link>
      )}
      {article.kicker && <p className={KICKER_CLASS}>{article.kicker}</p>}
      <h3 className={`headline mt-1 ${TITLE_SIZES[variant]}`}>
        <Link href={href} className="story-link">
          {article.title}
        </Link>
      </h3>
      {(variant === "lead" || variant === "standard") && (
        <p className="mt-2 line-clamp-3 text-sm leading-6 text-ink-soft">{article.summary}</p>
      )}
      <MetaRow article={article} labels={labels} />
    </article>
  );
}
