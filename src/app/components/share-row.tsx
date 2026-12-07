"use client";

import { useEffect, useState } from "react";
import type { LinkItemView } from "@/lib/settings";

// Share links are stored as intent templates: {url} and {title} are filled in
// in the browser, because the canonical URL depends on the host the reader is
// on (localhost, preview, production). Resolving happens in an effect so the
// markup is identical on the server and on the client's first render.
//
// The hrefs stay unset until that effect runs, so the anchor is inert but
// fully styled during the first paint rather than pointing at a raw template.
function resolveHref(template: string, title: string) {
  return template
    .replaceAll("{url}", encodeURIComponent(window.location.href))
    .replaceAll("{title}", encodeURIComponent(title));
}

const linkClass =
  "inline-block rounded-full border border-line-strong px-3 py-1 text-xs font-semibold text-ink-soft transition-colors hover:border-ink hover:text-ink";

export function ShareRow({
  heading,
  title,
  items,
}: {
  heading: string;
  title: string;
  items: LinkItemView[];
}) {
  const [hrefs, setHrefs] = useState<Record<string, string> | null>(null);

  useEffect(() => {
    setHrefs(
      Object.fromEntries(
        items.map((item) => [item.id, item.href === "copy" ? "copy" : resolveHref(item.href, title)]),
      ),
    );
  }, [items, title]);

  if (items.length === 0) return null;

  return (
    <ul className="mt-6 flex flex-wrap items-center gap-2">
      <li className="text-xs font-semibold text-ink-muted">{heading}</li>
      {items.map((item) => {
        const href = hrefs?.[item.id];

        return (
          <li key={item.id}>
            {href === "copy" ? (
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(window.location.href);
                }}
                className={linkClass}
              >
                {item.label}
              </button>
            ) : (
              <a
                href={href}
                {...(item.isExternal && href
                  ? { target: "_blank", rel: "noopener noreferrer" }
                  : {})}
                className={linkClass}
              >
                {item.label}
              </a>
            )}
          </li>
        );
      })}
    </ul>
  );
}
