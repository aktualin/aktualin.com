import Image from "next/image";
import type { Root } from "hast";
import { toJsxRuntime, type Components } from "hast-util-to-jsx-runtime";
import { Fragment, jsx, jsxs } from "react/jsx-runtime";
import { YouTubeEmbed } from "@/app/components/youtube-embed";
import { SandboxEmbed } from "@/app/components/sandbox-embed";
import { ChartEmbed } from "@/app/components/chart-embed";
import { Download, FileText } from "lucide-react";

// Article bodies are Markdown; this is the only place the reader-facing markup
// for them is shaped. Classes mirror what the old block renderer produced, so
// the editorial look survives the switch.

function Figure({
  url,
  alt,
  caption,
  credit,
}: {
  url: string;
  alt: string;
  caption?: string;
  credit?: string;
}) {
  return (
    <figure className="my-6">
      <div className="relative aspect-[16/9] overflow-hidden rounded-lg">
        <Image
          src={url}
          alt={alt}
          fill
          sizes="(min-width: 768px) 720px, 100vw"
          className="object-cover"
        />
      </div>
      {(caption || credit) && (
        <figcaption className="mt-2 text-xs text-ink-muted">
          {caption}
          {credit && <span className="ml-1 font-semibold">({credit})</span>}
        </figcaption>
      )}
    </figure>
  );
}

// Built per render so the one piece of copy a body can need (the YouTube
// facade's fallback label) still comes from the settings layer.
function buildComponents(videoTitle: string): Components {
  return {
    p: ({ children }) => (
      <p className="my-4 text-lg leading-8 text-ink-soft">{children}</p>
    ),
    h2: ({ children }) => (
      <h2 className="headline mt-8 text-2xl">{children}</h2>
    ),
    h3: ({ children }) => <h3 className="headline mt-6 text-xl">{children}</h3>,
    h4: ({ children }) => <h4 className="headline mt-6 text-lg">{children}</h4>,
    blockquote: ({ children }) => (
      <blockquote className="my-6 border-l-4 border-brand pl-5 text-xl font-semibold leading-8 text-ink">
        {children}
      </blockquote>
    ),
    ul: ({ children }) => (
      <ul className="my-4 list-disc space-y-2 pl-6 text-lg leading-8 text-ink-soft">
        {children}
      </ul>
    ),
    ol: ({ children }) => (
      <ol className="my-4 list-decimal space-y-2 pl-6 text-lg leading-8 text-ink-soft">
        {children}
      </ol>
    ),
    li: ({ children }) => <li>{children}</li>,
    a: ({ href, children }) => (
      <a
        href={href}
        className="font-semibold text-brand underline decoration-brand/30 underline-offset-2 hover:text-brand-dark"
        rel={href?.startsWith("http") ? "noopener noreferrer" : undefined}
        target={href?.startsWith("http") ? "_blank" : undefined}
      >
        {children}
      </a>
    ),
    strong: ({ children }) => (
      <strong className="font-bold text-ink">{children}</strong>
    ),
    em: ({ children }) => <em className="italic">{children}</em>,
    hr: () => <hr className="my-8 border-line" />,
    code: ({ children }) => (
      <code className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[0.9em] text-ink">
        {children}
      </code>
    ),
    pre: ({ children }) => (
      <pre className="my-6 overflow-x-auto rounded-lg bg-masthead p-4 font-mono text-sm text-white">
        {children}
      </pre>
    ),
    table: ({ children }) => (
      <div className="my-6 overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          {children}
        </table>
      </div>
    ),
    th: ({ children }) => (
      <th className="border-b border-line-strong px-3 py-2 font-semibold text-ink">
        {children}
      </th>
    ),
    td: ({ children }) => (
      <td className="border-b border-line px-3 py-2 text-ink-soft">
        {children}
      </td>
    ),
    img: ({ src, alt }) =>
      typeof src === "string" ? <Figure url={src} alt={alt ?? ""} /> : null,
    div: (props) => {
      // hast-util-to-jsx-runtime hands component props to us as HTML attribute
      // names (`data-embed`), not camelCase properties, so read them directly.
      const data = props as Record<string, unknown>;
      const attr = (name: string) => {
        const value = data[`data-${name}`];
        return typeof value === "string" ? value : undefined;
      };
      const embed = attr("embed");

      if (embed === "youtube" && attr("id")) {
        return (
          <YouTubeEmbed id={attr("id")!} title={attr("title") ?? videoTitle} />
        );
      }

      if (embed === "sandbox" && attr("lang") && attr("code")) {
        return (
          <SandboxEmbed code={attr("code")!} lang={attr("lang")!} height={attr("height")} />
        );
      }

      if (embed === "chart") {
        return (
          <ChartEmbed
            indicator={attr("indicator")}
            range={attr("range")}
            title={attr("title")}
          />
        );
      }

      if (embed === "media-file" && attr("url")) {
        const sizeBytes = Number(attr("size"));
        const sizeLabel = Number.isFinite(sizeBytes) && sizeBytes > 0
          ? sizeBytes >= 1024 * 1024
            ? `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`
            : `${Math.max(1, Math.round(sizeBytes / 1024))} KB`
          : "";
        const mimeLabel = attr("mime")?.split("/").pop()?.toUpperCase() ?? "BERKAS";
        return (
          <figure className="my-6 rounded-lg border border-line bg-surface p-4">
            <div className="flex flex-wrap items-center gap-4">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-brand">
                <FileText className="size-5" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-ink">{attr("filename") ?? "Berkas lampiran"}</p>
                <p className="text-xs text-ink-muted">
                  {mimeLabel}
                  {sizeLabel ? ` · ${sizeLabel}` : ""}
                </p>
                {(attr("caption") || attr("credit")) && (
                  <p className="mt-1 text-xs text-ink-muted">
                    {attr("caption")}
                    {attr("credit") && <span className="ml-1 font-semibold">({attr("credit")})</span>}
                  </p>
                )}
              </div>
              <a
                href={attr("url")!}
                className="inline-flex items-center gap-1.5 rounded-md bg-brand px-3.5 py-2 text-sm font-semibold text-white hover:bg-brand-dark"
              >
                <Download className="size-4" aria-hidden />
                Unduh
              </a>
            </div>
          </figure>
        );
      }

      if (embed === "media-image" && attr("url")) {
        return (
          <Figure
            url={attr("url")!}
            alt={attr("alt") ?? ""}
            caption={attr("caption")}
            credit={attr("credit")}
          />
        );
      }

      if (embed === "media-video" && attr("url")) {
        const caption = attr("caption");
        const credit = attr("credit");
        return (
          <figure className="my-6">
            <video
              controls
              preload="metadata"
              poster={attr("poster") || undefined}
              className="w-full rounded-lg bg-black"
            >
              <source src={attr("url")!} type="video/mp4" />
            </video>
            {(caption || credit) && (
              <figcaption className="mt-2 text-xs text-ink-muted">
                {caption}
                {credit && (
                  <span className="ml-1 font-semibold">({credit})</span>
                )}
              </figcaption>
            )}
          </figure>
        );
      }

      return <div>{props.children}</div>;
    },
  };
}

export function ArticleContent({
  tree,
  videoTitle,
}: {
  tree: Root;
  videoTitle: string;
}) {
  return toJsxRuntime(tree, {
    Fragment,
    jsx,
    jsxs,
    components: buildComponents(videoTitle),
  });
}
