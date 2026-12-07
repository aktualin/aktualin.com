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

// Cache the parsed hast tree, not the React output: it is plain JSON, it is the
// expensive half (a full unified pipeline plus one DB round trip for media),
// and the cheap tree→JSX conversion still happens per render inside the
// component. Keyed on the body itself, so an edit is a new entry and the
// article tag invalidation drops the old one.
export async function compileArticleBody(articleId: string, content: string): Promise<Root> {
  "use cache";
  cacheLife("hours");
  cacheTag(tags.article(articleId), tags.articles);

  const handles = scanMediaHandles(content);
  const rows = handles.length
    ? await prisma.mediaAsset.findMany({ where: { handle: { in: handles } } })
    : [];

  const media = new Map<string, MarkdownMedia>(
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
      },
    ]),
  );

  const processor = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkDirective)
    .use(remarkAktualin, media)
    .use(remarkRehype, { allowDangerousHtml: false })
    .use(rehypeSanitize, articleSchema);

  const mdast = processor.parse(content);
  return (await processor.run(mdast)) as Root;
}
