"use client";

import { useMemo, useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  MAX_EMBED_BYTES,
  SandboxEmbed,
  clampEmbedHeight,
  encodeEmbedCode,
  type EmbedLang,
} from "@/app/components/sandbox-embed";

export interface EmbedPayload {
  lang: EmbedLang;
  code: string;
  height: number;
}

const LANGUAGE_OPTIONS: { value: EmbedLang; label: string }[] = [
  { value: "html", label: "HTML" },
  { value: "js", label: "JavaScript" },
  { value: "css", label: "CSS" },
];

function byteLength(value: string) {
  return new TextEncoder().encode(value).length;
}

// The editor-side counterpart of SandboxEmbed. It validates the payload before
// it ever reaches Markdown (size, fence safety) and shows the same sandboxed
// preview the reader will get, so an author sees a broken embed before saving.
export function EmbedDialog({
  open,
  onClose,
  onInsert,
}: {
  open: boolean;
  onClose: () => void;
  onInsert: (payload: EmbedPayload) => void;
}) {
  const [lang, setLang] = useState<EmbedLang>("html");
  const [height, setHeight] = useState("360");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");

  const bytes = byteLength(code);
  const preview = useMemo(() => {
    if (!code.trim()) return "";
    try {
      return encodeEmbedCode(code);
    } catch {
      return "";
    }
  }, [code]);

  if (!open) return null;

  function submit() {
    if (!code.trim()) {
      setError("Kode embed masih kosong.");
      return;
    }
    if (bytes > MAX_EMBED_BYTES) {
      setError(
        `Kode ${Math.ceil(bytes / 1024)} KB melebihi batas ${MAX_EMBED_BYTES / 1024} KB.`,
      );
      return;
    }
    if (code.includes("```")) {
      setError("Kode tidak boleh memuat tiga backtick (```) karena akan memutus blok Markdown.");
      return;
    }
    setError("");
    onInsert({ lang, code, height: clampEmbedHeight(height) });
    setCode("");
    setError("");
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Sisipkan embed"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-surface shadow-2xl">
        <header className="flex items-center justify-between border-b border-line px-5 py-4">
          <div>
            <h2 className="text-lg font-bold">Sisipkan embed</h2>
            <p className="text-xs text-ink-muted">
              Kode berjalan di iframe sandbox tanpa akses ke halaman ini.
            </p>
          </div>
          <Button type="button" size="sm" variant="ghost" onClick={onClose} aria-label="Tutup">
            <X className="size-4" />
          </Button>
        </header>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="embed-lang">Bahasa</Label>
              <select
                id="embed-lang"
                value={lang}
                onChange={(event) => setLang(event.target.value as EmbedLang)}
                className="h-9 w-full rounded-md border border-line bg-surface px-3 text-sm"
              >
                {LANGUAGE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="embed-height">Tinggi (px)</Label>
              <Input
                id="embed-height"
                type="number"
                min={120}
                max={2000}
                step={10}
                value={height}
                onChange={(event) => setHeight(event.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <Label htmlFor="embed-code">Kode {lang.toUpperCase()}</Label>
              <span
                className={`text-xs ${bytes > MAX_EMBED_BYTES ? "font-semibold text-brand" : "text-ink-muted"}`}
              >
                {Math.ceil(bytes / 1024)} / {MAX_EMBED_BYTES / 1024} KB
              </span>
            </div>
            <Textarea
              id="embed-code"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              rows={10}
              spellCheck={false}
              placeholder={
                lang === "html"
                  ? '<figure>…</figure>'
                  : lang === "js"
                    ? "document.body.textContent = 'Halo';"
                    : "body { color: #0f172a; }"
              }
              className="font-mono text-xs"
            />
          </div>

          <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            JavaScript dan CSS hanya berjalan di halaman web. Email dan newsletter
            tidak menjalankan skrip, jadi sertakan selalu teks alternatif.
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
              Pratinjau
            </p>
            {preview ? (
              <SandboxEmbed
                code={preview}
                lang={lang}
                height={Math.min(clampEmbedHeight(height), 320)}
                title="Pratinjau embed"
              />
            ) : (
              <p className="rounded-lg border border-dashed border-line-strong px-4 py-6 text-center text-sm text-ink-muted">
                Pratinjau muncul setelah kode diisi.
              </p>
            )}
          </div>

          {error && (
            <p role="alert" className="rounded-lg border border-brand/30 bg-brand/5 px-3 py-2 text-sm font-medium text-brand">
              {error}
            </p>
          )}
        </div>

        <footer className="flex items-center justify-end gap-2 border-t border-line px-5 py-3">
          <Button type="button" variant="ghost" onClick={onClose}>
            Batal
          </Button>
          <Button type="button" onClick={submit} disabled={bytes > MAX_EMBED_BYTES}>
            Sisipkan embed
          </Button>
        </footer>
      </div>
    </div>
  );
}
