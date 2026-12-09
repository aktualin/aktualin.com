"use client";

// Sandboxed embed for author-supplied HTML/JS/CSS.
//
// The code travels through Markdown as base64 (data-code) so quotes, fences
// and `<` in the payload can never break out of the attribute. At render time
// it is decoded and handed to an <iframe srcDoc> whose sandbox is exactly
// `allow-scripts` — deliberately WITHOUT `allow-same-origin`, so the framed
// document gets an opaque origin: it can run its own script but cannot touch
// the parent page, its cookies or its storage. Raw author HTML is never
// rendered into the host document itself.

export type EmbedLang = "html" | "js" | "css";

export const MAX_EMBED_BYTES = 64 * 1024;
export const MIN_EMBED_HEIGHT = 120;
export const MAX_EMBED_HEIGHT = 2000;
export const DEFAULT_EMBED_HEIGHT = 360;

/** Unicode-safe base64 (plain btoa throws on non-Latin-1 input). */
export function encodeEmbedCode(code: string): string {
  const bytes = new TextEncoder().encode(code);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function decodeEmbedCode(encoded: string): string {
  const binary = atob(encoded.replace(/\s+/g, ""));
  const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function clampEmbedHeight(value: number | string): number {
  const parsed = typeof value === "string" ? Number(value) : value;
  if (!Number.isFinite(parsed) || parsed <= 0) return DEFAULT_EMBED_HEIGHT;
  return Math.min(MAX_EMBED_HEIGHT, Math.max(MIN_EMBED_HEIGHT, Math.round(parsed)));
}

function isEmbedLang(value: string): value is EmbedLang {
  return value === "html" || value === "js" || value === "css";
}

function buildSrcDoc(lang: EmbedLang, code: string): string {
  if (lang === "js") {
    return [
      "<!doctype html><html><head><meta charset=\"utf-8\">",
      "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">",
      "<style>html,body{margin:0;padding:12px;font-family:system-ui,sans-serif}</style></head>",
      "<body><script>",
      code,
      "</script></body></html>",
    ].join("");
  }
  if (lang === "css") {
    // A stylesheet alone paints nothing; wrap sample content so the author
    // (and the reader) can actually see the effect.
    return [
      "<!doctype html><html><head><meta charset=\"utf-8\">",
      "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">",
      "<style>",
      code,
      "</style></head><body>",
      "<h1>Contoh judul</h1><p>Pratinjau gaya ini diterapkan pada teks ini.",
      " Ubah kode CSS untuk melihat hasilnya.</p>",
      "</body></html>",
    ].join("");
  }
  // html — full documents are used as-is; fragments get a minimal shell.
  if (/<html[\s>]/i.test(code)) return code;
  return [
    "<!doctype html><html><head><meta charset=\"utf-8\">",
    "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">",
    "<style>html,body{margin:0}img,svg,video,iframe{max-width:100%}</style></head>",
    "<body>",
    code,
    "</body></html>",
  ].join("");
}

export interface SandboxEmbedProps {
  /** Base64-encoded embed code (see encodeEmbedCode). */
  code: string;
  lang: EmbedLang | string;
  height?: number | string;
  title?: string;
}

export function SandboxEmbed({ code, lang, height, title }: SandboxEmbedProps) {
  const resolvedHeight = clampEmbedHeight(height ?? DEFAULT_EMBED_HEIGHT);
  const label = title ?? "Embed interaktif";

  if (!isEmbedLang(lang)) {
    return (
      <div className="my-6 rounded-lg border border-brand/30 bg-brand/5 px-4 py-3 text-sm text-brand" role="alert">
        Jenis embed tidak dikenal: {String(lang)}
      </div>
    );
  }

  let decoded = "";
  try {
    decoded = decodeEmbedCode(code);
  } catch {
    return (
      <div className="my-6 rounded-lg border border-brand/30 bg-brand/5 px-4 py-3 text-sm text-brand" role="alert">
        Kode embed rusak dan tidak dapat ditampilkan.
      </div>
    );
  }

  if (!decoded.trim()) {
    return (
      <div className="my-6 rounded-lg border border-dashed border-line-strong px-4 py-6 text-center text-sm text-ink-muted">
        Embed {lang.toUpperCase()} kosong.
      </div>
    );
  }

  return (
    <figure className="my-6 overflow-hidden rounded-lg border border-line-strong bg-surface">
      <iframe
        title={label}
        sandbox="allow-scripts"
        srcDoc={buildSrcDoc(lang, decoded)}
        referrerPolicy="no-referrer"
        loading="lazy"
        style={{ height: resolvedHeight }}
        className="block h-auto w-full border-0"
      />
      <figcaption className="border-t border-line px-3 py-1.5 text-[11px] text-ink-muted">
        Konten interaktif dari redaksi — berjalan terisolasi, tidak dapat mengakses halaman ini.
      </figcaption>
    </figure>
  );
}
