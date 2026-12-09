import { cacheLife, cacheTag } from "next/cache";
import type { Root } from "hast";
import { unified } from "unified";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkDirective from "remark-directive";
import remarkRehype from "remark-rehype";
import rehypeSanitize from "rehype-sanitize";
import { prisma } from "@/lib/prisma";
import { tags } from "@/lib/revalidate";
import { articleSchema } from "./schema";
import { remarkAktualin } from "./remark-aktualin";
import { scanMediaHandles, type MarkdownMedia } from "./media";

async function loadMedia(content: string) {
  const handles = scanMediaHandles(content);
  const rows = handles.length
    ? await prisma.mediaAsset.findMany({ where: { handle: { in: handles } } })
    : [];

  return new Map<string, MarkdownMedia>(
    rows.map((row) => [
      row.handle,
      {
        handle: row.handle,
        kind: row.kind,
        url: row.url,
        alt: row.alt,
        caption: row.caption,
        credit: row.credit,
        width: row.width,
        height: row.height,
        posterUrl: row.posterUrl,
        durationMs: row.durationMs,
        mimeType: row.mimeType,
        byteSize: row.byteSize,
      },
    ]),
  );
}

async function processMarkdown(content: string, media: Map<string, MarkdownMedia>): Promise<Root> {
  const processor = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkDirective)
    .use(remarkAktualin, media)
    .use(remarkRehype, { allowDangerousHtml: false })
    .use(rehypeSanitize, articleSchema);

  return (await processor.run(processor.parse(content))) as Root;
}

// Cache the parsed hast tree, not the React output: it is plain JSON, it is the
// expensive half (a full unified pipeline plus one DB round trip for media),
// and the cheap tree→JSX conversion still happens per render inside the
// component. Keyed on the body itself, so an edit is a new entry and the
// article tag invalidation drops the old one.
export async function compileArticleBody(articleId: string, content: string): Promise<Root> {
  "use cache";
  cacheLife("hours");
  cacheTag(tags.article(articleId), tags.articles);

  return processMarkdown(content, await loadMedia(content));
}

export async function compilePageBody(pageId: string, content: string): Promise<Root> {
  "use cache";
  cacheLife("hours");
  cacheTag(tags.page(pageId), tags.pages);

  return processMarkdown(content, await loadMedia(content));
}

// The admin preview pane. Deliberately shares the exact processor above — a
// preview that renders differently from the published page is worse than no
// preview — but skips the cache, because a half-typed draft has no stable key.
export async function renderMarkdownPreview(content: string): Promise<Root> {
  return processMarkdown(content, await loadMedia(content));
}
