"use client";

import type { LinkItemView } from "@/lib/settings";
import { ShareIcon } from "@/components/icons/social-icons";
import {
  resolveShareHref,
  shareAriaLabel,
  shareButtonClass,
  useShareActions,
} from "@/app/components/share-row";

// Desktop-only vertical rail pinned to the left of the article body. It stays
// out of the mobile flow entirely (`hidden lg:flex`) so touch readers use the
// inline ShareRow instead. Icons are labelled for assistive tech even though
// the visible text is omitted.
export function ShareRail({
  title,
  items,
  pageUrl,
}: {
  title: string;
  items: LinkItemView[];
  pageUrl: string;
}) {
  const { url, copied, copy, share } = useShareActions(pageUrl, title);

  if (items.length === 0) return null;

  return (
    <div className="sticky top-32 hidden shrink-0 flex-col items-center gap-2 lg:flex">
      <span className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
        Bagikan
      </span>
      <ul className="flex flex-col items-center gap-2">
        {items.map((item) => {
          const icon = (item.icon ?? "").toLowerCase();
          const isCopy = item.href === "copy" || icon === "copy";
          const isNativeShare = item.href === "share" || icon === "share";
          const platform = icon === "instagram" || icon === "tiktok" ? icon : null;
          const href =
            !isCopy && !isNativeShare && !platform && url
              ? resolveShareHref(item.href, url, title)
              : undefined;
          const aria = shareAriaLabel(item);

          return (
            <li key={item.id}>
              {isCopy ? (
                <button
                  type="button"
                  onClick={() => void copy(url)}
                  aria-label={aria}
                  title={aria}
                  className={shareButtonClass(item.icon)}
                >
                  <ShareIcon name={item.icon} size={18} />
                </button>
              ) : isNativeShare ? (
                <button
                  type="button"
                  onClick={() => void share("native")}
                  aria-label={aria}
                  title={aria}
                  className={shareButtonClass(item.icon)}
                >
                  <ShareIcon name={item.icon} size={18} />
                </button>
              ) : platform ? (
                <button
                  type="button"
                  onClick={() => void share(platform)}
                  aria-label={aria}
                  title={aria}
                  className={shareButtonClass(item.icon)}
                >
                  <ShareIcon name={item.icon} size={18} />
                </button>
              ) : (
                <a
                  href={href}
                  {...(item.isExternal && href
                    ? { target: "_blank", rel: "noopener noreferrer" }
                    : {})}
                  aria-label={aria}
                  title={aria}
                  aria-disabled={href ? undefined : true}
                  className={`${shareButtonClass(item.icon)} ${href ? "" : "pointer-events-none opacity-50"}`}
                >
                  <ShareIcon name={item.icon} size={18} />
                </a>
              )}
            </li>
          );
        })}
      </ul>
      <span role="status" aria-live="polite" className="sr-only">
        {copied ? "Tautan disalin" : ""}
      </span>
    </div>
  );
}
