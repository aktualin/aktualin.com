import type { Root, RootContent } from "mdast";
import { visit } from "unist-util-visit";
import type { MarkdownMedia } from "./media";

// Directives are real Markdown that degrades to visible text in any other
// renderer, and carry typed attributes. The visitor rewrites them into plain
// hast elements (data-hName/hProperties) that remark-rehype then emits; nothing
// author-written ever reaches the DOM as raw HTML.

interface DirectiveLike {
  type: string;
  name?: string;
  attributes?: Record<string, string | null | undefined> | null;
  data?: Record<string, unknown>;
  lang?: string | null;
  meta?: string | null;
  value?: string;
}

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const BASE64 = /^[A-Za-z0-9+/=\s]+$/;

// Embed payloads are capped twice: here at transform time (so a cached tree
// can never carry an oversized blob) and again in the editor dialog. Keep in
// sync with MAX_EMBED_BYTES in src/app/components/sandbox-embed.tsx.
const MAX_EMBED_BYTES = 64 * 1024;
const MIN_EMBED_HEIGHT = 120;
const MAX_EMBED_HEIGHT = 2000;

function text(value: string | null | undefined) {
  return value ?? "";
}

function clampHeight(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 360;
  return Math.min(MAX_EMBED_HEIGHT, Math.max(MIN_EMBED_HEIGHT, Math.round(value)));
}

function encodeBase64(value: string): string {
  return Buffer.from(value, "utf8").toString("base64");
}

function mediaProperties(
  asset: MarkdownMedia,
  attributes: Record<string, string | null | undefined>,
): Record<string, string> {
  const caption = text(attributes.caption) || text(asset.caption);
  const credit = asset.credit ?? "";

  if (asset.kind === "VIDEO") {
    return {
      dataEmbed: "media-video",
      dataUrl: asset.url,
      dataPoster: text(asset.posterUrl),
      dataCaption: caption,
      dataCredit: credit,
      dataWidth: String(asset.width ?? ""),
      dataHeight: String(asset.height ?? ""),
      dataDuration: String(asset.durationMs ?? ""),
    };
  }

  if (asset.kind === "FILE") {
    // Route through /api/download/[handle] so the counter increments and the
    // attachment filename is applied; never expose the storage URL directly.
    return {
      dataEmbed: "media-file",
      dataUrl: `/api/download/${asset.handle}`,
      dataFilename: text(asset.alt) || asset.handle,
      dataMime: asset.mimeType,
      dataSize: String(asset.byteSize),
      dataCaption: caption,
      dataCredit: credit,
    };
  }

  return {
    dataEmbed: "media-image",
    dataUrl: asset.url,
    dataAlt: asset.alt,
    dataCaption: caption,
    dataCredit: credit,
  };
}

export function remarkAktualin(media: Map<string, MarkdownMedia>) {
  return (tree: Root) => {
    visit(tree, (node, index, parent) => {
      const directive = node as unknown as DirectiveLike;

      // Fenced embed blocks written by the TipTap editor:
      //   ```embed-html height=480
      //   …markup…
      //   ```
      if (directive.type === "code") {
        const lang = directive.lang ?? "";
        if (lang.startsWith("embed-")) {
          const embedLang = lang.slice("embed-".length);
          const code = directive.value ?? "";
          const heightMatch = /height=(\d+)/.exec(directive.meta ?? "");
          const drop = () => {
            if (parent && typeof index === "number") {
              (parent.children as RootContent[]).splice(index, 1);
              return index;
            }
            return;
          };
          if (
            (embedLang !== "html" && embedLang !== "js" && embedLang !== "css") ||
            Buffer.byteLength(code, "utf8") > MAX_EMBED_BYTES
          ) {
            return drop();
          }
          directive.data = {
            hName: "div",
            hProperties: {
              dataEmbed: "sandbox",
              dataLang: embedLang,
              dataCode: encodeBase64(code),
              dataHeight: String(clampHeight(heightMatch ? Number(heightMatch[1]) : 360)),
            },
          };
          return;
        }
        return;
      }

      if (directive.type === "leafDirective") {
        const attributes = directive.attributes ?? {};
        let properties: Record<string, string> | null = null;

        if (directive.name === "youtube") {
          const id = text(attributes.id);
          // Reject at transform time, not render time: the cached tree must
          // never contain an unvalidated embed id.
          if (YOUTUBE_ID.test(id)) {
            properties = {
              dataEmbed: "youtube",
              dataId: id,
              dataTitle: text(attributes.title) || "Video YouTube",
            };
          }
        } else if (
          directive.name === "media" ||
          directive.name === "video" ||
          directive.name === "download"
        ) {
          const asset = media.get(text(attributes.handle));
          if (asset) properties = mediaProperties(asset, attributes);
        } else if (directive.name === "embed") {
          // ::embed{type="html|js|css" height="360" code="<base64>"}
          // The code attribute is base64 so markup quotes cannot break the
          // directive; the editor's fenced form is the primary path.
          const embedType = text(attributes.type);
          const code = text(attributes.code).replace(/\s+/g, "");
          if (
            (embedType === "html" || embedType === "js" || embedType === "css") &&
            code &&
            BASE64.test(code) &&
            Buffer.from(code, "base64").byteLength <= MAX_EMBED_BYTES
          ) {
            properties = {
              dataEmbed: "sandbox",
              dataLang: embedType,
              dataCode: code,
              dataHeight: String(clampHeight(Number(text(attributes.height)) || 360)),
            };
          }
        } else if (directive.name === "chart") {
          // ::chart{indicator="usd-idr" range="90" title="…"}
          // Only the validated range vocabulary reaches the cached tree.
          const range = Number(text(attributes.range)) || 90;
          const safeRange = [7, 30, 90, 365, 1825].includes(range) ? range : 90;
          properties = {
            dataEmbed: "chart",
            dataIndicator: text(attributes.indicator) || "usd-idr",
            dataRange: String(safeRange),
            dataTitle: text(attributes.title),
          };
        }

        if (properties) {
          directive.data = { hName: "div", hProperties: properties };
          return;
        }

        // Unknown name, invalid id or missing handle: drop the node entirely.
        if (parent && typeof index === "number") {
          (parent.children as RootContent[]).splice(index, 1);
          return index;
        }
        return;
      }

      if (directive.type === "textDirective" || directive.type === "containerDirective") {
        if (parent && typeof index === "number") {
          (parent.children as RootContent[]).splice(index, 1);
          return index;
        }
        return;
      }

      if (node.type === "image" && node.url.startsWith("media:")) {
        const asset = media.get(node.url.slice("media:".length));
        if (!asset) {
          if (parent && typeof index === "number") {
            (parent.children as RootContent[]).splice(index, 1);
            return index;
          }
          return;
        }
        if (asset.kind === "FILE") {
          // An image node cannot carry a download card; route it through the
          // download endpoint instead of ever rendering the storage URL.
          node.url = `/api/download/${asset.handle}`;
        } else {
          node.url = asset.url;
        }
        node.alt = node.alt || asset.alt;
      }
    });
  };
}
