"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import Link from "next/link";
import type { Root } from "hast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SelectField } from "@/app/(admin)/admin/components/form-fields";
import { ArticleContent } from "@/app/components/article-content";
import {
  previewPageAction,
  savePageAction,
  type PageFormState,
} from "./actions";
import type { PageStatus } from "@/generated/prisma/enums";

export interface PageEditorValues {
  id?: string;
  title: string;
  slug: string;
  summary: string;
  content: string;
  status: PageStatus;
}

export interface PageEditorOptions {
  images: { id: string; handle: string; label: string }[];
}

const STATUS_OPTIONS: { value: PageStatus; label: string }[] = [
  { value: "DRAFT", label: "Draf" },
  { value: "PUBLISHED", label: "Terbit" },
];

function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90);
}

export function PageEditor({
  initial,
  options,
  videoTitle,
}: {
  initial: PageEditorValues;
  options: PageEditorOptions;
  videoTitle: string;
}) {
  const [state, formAction, pending] = useActionState<PageFormState, FormData>(
    savePageAction,
    { error: null },
  );

  const [title, setTitle] = useState(initial.title);
  const [slug, setSlug] = useState(initial.slug);
  const [slugTouched, setSlugTouched] = useState(Boolean(initial.id));
  const [content, setContent] = useState(initial.content);
  const [preview, setPreview] = useState<Root | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [isPreviewPending, startPreview] = useTransition();
  const [mediaHandle, setMediaHandle] = useState(options.images[0]?.handle ?? "");

  const textareaRef = useRef<HTMLTextAreaElement>(null);

  function insert(snippet: string, selectOffset?: number) {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const next = content.slice(0, start) + snippet + content.slice(end);
    setContent(next);
    requestAnimationFrame(() => {
      textarea.focus();
      const caret = start + (selectOffset ?? snippet.length);
      textarea.setSelectionRange(caret, caret);
    });
  }

  function runPreview() {
    setPreviewOpen(true);
    setPreviewError(null);
    startPreview(async () => {
      try {
        setPreview(await previewPageAction(content));
      } catch {
        setPreviewError("Pratinjau gagal dirender.");
      }
    });
  }

  return (
    <form action={formAction} className="space-y-6">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="content" value={content} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {initial.id ? "Sunting halaman" : "Halaman baru"}
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Halaman statis untuk tautan footer seperti Tentang Kami atau Kebijakan
            Privasi. Isi memakai Markdown yang sama dengan artikel.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" onClick={runPreview}>
            Pratinjau
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? "Menyimpan…" : "Simpan"}
          </Button>
        </div>
      </div>

      {state.error && (
        <p
          role="alert"
          className="rounded-lg border border-brand/30 bg-brand/5 px-4 py-3 text-sm font-medium text-brand"
        >
          {state.error}
        </p>
      )}

      <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="title">Judul</Label>
            <Input
              id="title"
              name="title"
              value={title}
              required
              onChange={(event) => {
                setTitle(event.target.value);
                if (!slugTouched) setSlug(slugify(event.target.value));
              }}
              className="text-lg font-semibold"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="slug">Slug URL</Label>
            <Input
              id="slug"
              name="slug"
              value={slug}
              onChange={(event) => {
                setSlugTouched(true);
                setSlug(event.target.value);
              }}
              className="font-mono text-sm"
            />
            <p className="text-xs text-ink-muted">
              Alamat publik: <span className="font-mono">/halaman/{slug || "…"}</span>.
              Mengubah slug tidak otomatis memperbarui tautan footer — perbarui di
              menu <Link href="/admin/links" className="font-semibold text-brand hover:underline">Tautan</Link>.
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="summary">Ringkasan</Label>
            <Textarea
              id="summary"
              name="summary"
              defaultValue={initial.summary}
              rows={2}
              placeholder="Kalimat pembuka yang tampil di bawah judul (opsional)."
            />
          </div>

          <Separator />

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="content">Isi (Markdown)</Label>
              <div className="flex flex-wrap gap-1">
                {[
                  { label: "B", title: "Tebal", snippet: "**teks**", offset: 2 },
                  { label: "I", title: "Miring", snippet: "_teks_", offset: 1 },
                  { label: "H2", title: "Subjudul", snippet: "## Subjudul\n\n" },
                  { label: "❝", title: "Kutipan", snippet: "> kutipan\n\n" },
                  { label: "Daftar", title: "Daftar butir", snippet: "- butir\n- butir\n\n" },
                  { label: "Tautan", title: "Tautan", snippet: "[teks](https://)", offset: 1 },
                ].map((item) => (
                  <Button
                    key={item.label}
                    type="button"
                    size="sm"
                    variant="outline"
                    title={item.title}
                    onClick={() => insert(item.snippet, item.offset)}
                  >
                    {item.label}
                  </Button>
                ))}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  title="Sisipkan YouTube"
                  onClick={() => insert('::youtube{id="" title=""}', 12)}
                >
                  YouTube
                </Button>
              </div>
            </div>
            <Textarea
              id="content"
              ref={textareaRef}
              value={content}
              onChange={(event) => setContent(event.target.value)}
              rows={22}
              className="font-mono text-sm leading-6"
              spellCheck={false}
            />
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-ink-muted">Media</span>
              <Select value={mediaHandle || undefined} onValueChange={setMediaHandle}>
                <SelectTrigger className="max-w-xs" aria-label="Pilih media">
                  <SelectValue
                    placeholder={options.images.length ? "Pilih media" : "Belum ada media"}
                  />
                </SelectTrigger>
                <SelectContent>
                  {options.images.map((image) => (
                    <SelectItem key={image.id} value={image.handle}>
                      {image.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!mediaHandle}
                onClick={() => insert(`\n\n::media{handle="${mediaHandle}"}\n\n`)}
              >
                Sisipkan
              </Button>
            </div>
          </div>

          {previewOpen && (
            <div className="rounded-xl border border-line bg-surface p-6">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-muted">
                  Pratinjau
                </h2>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setPreviewOpen(false)}
                >
                  Tutup
                </Button>
              </div>
              {previewError && <p className="text-sm text-brand">{previewError}</p>}
              {isPreviewPending && <p className="text-sm text-ink-muted">Merender…</p>}
              {preview && <ArticleContent tree={preview} videoTitle={videoTitle} />}
            </div>
          )}
        </div>

        <aside className="space-y-5">
          <div className="space-y-2">
            <Label>Status</Label>
            <SelectField
              name="status"
              required
              defaultValue={initial.status}
              options={STATUS_OPTIONS.map((option) => ({
                value: option.value,
                label: option.label,
              }))}
            />
            <p className="text-xs text-ink-muted">
              Hanya halaman terbit yang dapat dibuka pembaca.
            </p>
          </div>

          <Separator />

          <div className="space-y-2 text-sm text-ink-muted">
            <p>
              Media dikelola di{" "}
              <Link href="/admin/media" className="font-semibold text-brand hover:underline">
                halaman media
              </Link>
              .
            </p>
            <p>Format sisipan: ::media{"{handle=&quot;…&quot;}"}</p>
          </div>
        </aside>
      </div>
    </form>
  );
}
