"use client";

import { useEffect, useState } from "react";
import type { LinkItemView } from "@/lib/settings";
import { ShareIcon } from "@/components/icons/social-icons";

// The absolute canonical URL is computed on the server (see the article page)
// so share intents point at the real domain even before hydration. The only
// client-side fallback is for callers that forgot to pass `pageUrl`.
//
// Share targets are still stored as intent templates; {url} and {title} are
// replaced here with the already-absolute URL.

type NativeShareTarget = "native" | "instagram" | "tiktok";

type ShareCapableNavigator = Navigator & {
  share?: (data: { title?: string; text?: string; url?: string }) => Promise<void>;
};

export function resolveShareHref(template: string, url: string, title: string) {
  return template
    .replaceAll("{url}", encodeURIComponent(url))
    .replaceAll("{title}", encodeURIComponent(title));
}

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Permission denied or an insecure origin: fall through to the legacy path.
  }

  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const copied = document.execCommand("copy");
    document.body.removeChild(area);
    return copied;
  } catch {
    return false;
  }
}

/**
 * Shared share behaviour for the inline row and the sticky rail: resolve the
 * absolute URL, copy to clipboard with 2s feedback, and use the native share
 * sheet when available.
 */
export function useShareActions(pageUrl: string, title: string) {
  const [url, setUrl] = useState(pageUrl);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (pageUrl) {
      setUrl(pageUrl);
      return;
    }
    // Fallback only: the server should always hand us an absolute canonical.
    setUrl(window.location.href);
  }, [pageUrl]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function copy(value?: string) {
    const ok = await copyToClipboard(value ?? url);
    if (ok) setCopied(true);
    return ok;
  }

  /**
   * Instagram and TikTok have no official web share intent. When the browser
   * exposes `navigator.share` we open the operating system's share sheet (where
   * both apps can be picked); otherwise we copy the caption + URL and open the
   * platform so the reader can paste it into a new post.
   */
  async function share(target: NativeShareTarget = "native") {
    if (typeof navigator !== "undefined") {
      const nav = navigator as ShareCapableNavigator;
      if (typeof nav.share === "function") {
        try {
          await nav.share({ title, text: title, url });
          return;
        } catch (error) {
          // The reader dismissed the sheet; do not surprise them with a copy.
          if (error instanceof DOMException && error.name === "AbortError") return;
        }
      }
    }

    if (target === "instagram" || target === "tiktok") {
      const caption = [title, url].filter(Boolean).join(" ");
      await copy(caption);
      window.open(
        target === "instagram" ? "https://instagram.com" : "https://tiktok.com",
        "_blank",
        "noopener,noreferrer",
      );
      return;
    }

    await copy(url);
  }

  return { url, copied, copy, share };
}

const buttonBase =
  "flex h-10 w-10 items-center justify-center rounded-full border border-line-strong bg-surface transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-surface";

// Brand colour lives on the button, the glyph inherits it via currentColor.
// Instagram cannot be a flat colour, so it gets the official gradient badge.
const brandClass: Record<string, string> = {
  whatsapp: "text-[#25D366] hover:border-[#25D366] hover:bg-[#25D366]/10",
  facebook: "text-[#1877F2] hover:border-[#1877F2] hover:bg-[#1877F2]/10",
  x: "text-black hover:border-black hover:bg-black/5",
  telegram: "text-[#26A5E4] hover:border-[#26A5E4] hover:bg-[#26A5E4]/10",
  linkedin: "text-[#0A66C2] hover:border-[#0A66C2] hover:bg-[#0A66C2]/10",
  threads: "text-black hover:border-black hover:bg-black/5",
  tiktok: "text-black hover:border-black hover:bg-black/5",
  instagram:
    "border-transparent bg-[linear-gradient(45deg,#f09433_0%,#e6683c_25%,#dc2743_50%,#cc2366_75%,#bc1888_100%)] text-white hover:brightness-95",
};

export function shareButtonClass(icon: string | null) {
  const brand = (icon ?? "").toLowerCase();
  return `${buttonBase} ${brandClass[brand] ?? "text-ink-soft hover:border-ink hover:text-ink"}`;
}

function shortLabel(label: string) {
  return label.split(/\s+/)[0] ?? label;
}

export function shareAriaLabel(item: LinkItemView) {
  if (item.href === "copy" || item.icon === "copy") return "Salin tautan artikel";
  if (item.href === "share" || item.icon === "share") return "Bagikan artikel";
  return `Bagikan ke ${item.label}`;
}

export function ShareRow({
  heading,
  title,
  items,
  pageUrl,
}: {
  heading: string;
  title: string;
  items: LinkItemView[];
  pageUrl: string;
}) {
  const { url, copied, copy, share } = useShareActions(pageUrl, title);

  if (items.length === 0) return null;

  return (
    <div>
      <p className="text-xs font-semibold text-ink-muted">{heading}</p>
      <ul className="mt-2 flex flex-wrap items-start gap-3">
        {items.map((item) => {
          const icon = (item.icon ?? "").toLowerCase();
          const isCopy = item.href === "copy" || icon === "copy";
          const isNativeShare = item.href === "share" || icon === "share";
          const platform = icon === "instagram" || icon === "tiktok" ? icon : null;
          const href =
            !isCopy && !isNativeShare && !platform && url
              ? resolveShareHref(item.href, url, title)
              : undefined;
          const label = shortLabel(item.label);
          const aria = shareAriaLabel(item);

          return (
            <li key={item.id} className="flex w-14 flex-col items-center gap-1">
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
              <span className="w-full truncate text-center text-[11px] font-medium text-ink-muted">
                {label}
              </span>
            </li>
          );
        })}
      </ul>
      <p
        role="status"
        aria-live="polite"
        className={copied ? "mt-2 text-xs font-semibold text-ink-soft" : "sr-only"}
      >
        {copied ? "Tautan disalin" : ""}
      </p>
    </div>
  );
}
