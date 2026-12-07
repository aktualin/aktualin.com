import { unified } from "unified";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkDirective from "remark-directive";
import { toString } from "mdast-util-to-string";

// Derived text for search. Markdown syntax, directive attributes and URLs are
// dropped — so searching "video" or "https" does not match every article that
// happens to contain an embed.
export function markdownToPlainText(markdown: string): string {
  if (!markdown) return "";
  const tree = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkDirective)
    .parse(markdown);
  return toString(tree).replace(/\s+/g, " ").trim();
}
