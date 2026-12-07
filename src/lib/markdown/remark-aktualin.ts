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
}

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

function text(value: string | null | undefined) {
  return value ?? "";
}

export function remarkAktualin(media: Map<string, MarkdownMedia>) {
  return (tree: Root) => {
    visit(tree, (node, index, parent) => {
      const directive = node as unknown as DirectiveLike;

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
        } else if (directive.name === "media" || directive.name === "video") {
          const asset = media.get(text(attributes.handle));
          if (asset) {
            properties =
              asset.kind === "VIDEO"
                ? {
                    dataEmbed: "media-video",
                    dataUrl: asset.url,
                    dataPoster: text(asset.posterUrl),
                    dataCaption: text(attributes.caption) || text(asset.caption),
                    dataCredit: asset.credit ?? "",
                    dataWidth: String(asset.width ?? ""),
                    dataHeight: String(asset.height ?? ""),
                    dataDuration: String(asset.durationMs ?? ""),
                  }
                : {
                    dataEmbed: "media-image",
                    dataUrl: asset.url,
                    dataAlt: asset.alt,
                    dataCaption: text(attributes.caption) || text(asset.caption),
                    dataCredit: asset.credit ?? "",
                  };
          }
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
        node.url = asset.url;
        node.alt = node.alt || asset.alt;
      }
    });
  };
}
