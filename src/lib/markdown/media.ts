export interface MarkdownMedia {
  handle: string;
  kind: "IMAGE" | "VIDEO";
  url: string;
  alt: string;
  caption: string | null;
  credit: string | null;
  width: number | null;
  height: number | null;
  posterUrl: string | null;
  durationMs: number | null;
}

// Handles referenced from a Markdown body. Two syntaxes are supported:
//   ::media{handle="pelabuhan-kontainer"}   (block-level directive)
//   ![alt](media:pelabuhan-kontainer)       (standard image syntax)
export function scanMediaHandles(markdown: string): string[] {
  const handles = new Set<string>();
  for (const match of markdown.matchAll(/::(?:media|video)\{([^}]*)\}/g)) {
    const attributes = match[1];
    const handle = /handle\s*=\s*"([^"]+)"/.exec(attributes)?.[1];
    if (handle) handles.add(handle);
  }
  for (const match of markdown.matchAll(/!\[[^\]]*\]\(media:([^)\s]+)\)/g)) {
    handles.add(match[1]);
  }
  return [...handles];
}
