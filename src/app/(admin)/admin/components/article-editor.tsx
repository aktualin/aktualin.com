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
import { CheckboxField, SelectField } from "./form-fields";
import { ArticleContent } from "@/app/components/article-content";
import {
  previewArticleAction,
  saveArticleAction,
  type ArticleFormState,
} from "@/app/(admin)/admin/actions";
import type { ArticleStatus } from "@/generated/prisma/enums";

export interface ArticleEditorValues {
  id?: string;
  title: string;
  slug: string;
  kicker: string;
  summary: string;
  content: string;
  categoryId: string;
  authorId: string;
  status: ArticleStatus;
  readMinutes: number;
  publishedAt: string;
  coverId: string;
  topicIds: string[];
  isBreaking: boolean;
  isFeatured: boolean;
  isLive: boolean;
}

export interface ArticleEditorOptions {
  categories: { id: string; name: string }[];
  authors: { id: string; name: string }[];
  topics: { id: string; name: string }[];
  images: { id: string; handle: string; label: string }[];
}

const STATUS_OPTIONS: { value: ArticleStatus; label: string }[] = [
  { value: "DRAFT", label: "Draf" },
  { value: "IN_REVIEW", label: "Ditinjau" },
  { value: "PUBLISHED", label: "Terbit" },
  { value: "ARCHIVED", label: "Arsip" },
];

function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90);
}

export function ArticleEditor({
  initial,
  options,
  videoTitle,
}: {
  initial: ArticleEditorValues;
  options: ArticleEditorOptions;
  videoTitle: string;
}) {
  const [state, formAction, pending] = useActionState<ArticleFormState, FormData>(
    saveArticleAction,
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

  // Insert a snippet at the caret, keeping the caret where a writer expects it.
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
        setPreview(await previewArticleAction(content));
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
            {initial.id ? "Sunting artikel" : "Artikel baru"}
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            {initial.id
              ? "Perubahan langsung memengaruhi situs setelah disimpan."
              : "Artikel disimpan sebagai draf sampai statusnya diubah."}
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
        <p role="alert" className="rounded-lg border border-brand/30 bg-brand/5 px-4 py-3 text-sm font-medium text-brand">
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
            <p className="text-xs text-ink-muted">Kosongkan untuk dibuat otomatis dari judul.</p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="kicker">Kicker</Label>
            <Input id="kicker" name="kicker" defaultValue={initial.kicker} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="summary">Ringkasan</Label>
            <Textarea id="summary" name="summary" defaultValue={initial.summary} rows={3} required />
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
                  <SelectValue placeholder={options.images.length ? "Pilih media" : "Belum ada media"} />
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
            <div id="preview-panel" className="rounded-xl border border-line bg-surface p-6">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-muted">
                  Pratinjau
                </h2>
                <Button type="button" size="sm" variant="ghost" onClick={() => setPreviewOpen(false)}>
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
              options={STATUS_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
            />
          </div>

          <div className="space-y-2">
            <Label>Kategori</Label>
            <SelectField
              name="categoryId"
              required
              defaultValue={initial.categoryId}
              placeholder="Pilih kategori"
              options={options.categories.map((c) => ({ value: c.id, label: c.name }))}
            />
          </div>

          <div className="space-y-2">
            <Label>Penulis</Label>
            <SelectField
              name="authorId"
              required
              defaultValue={initial.authorId}
              placeholder="Pilih penulis"
              options={options.authors.map((a) => ({ value: a.id, label: a.name }))}
            />
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Topik</legend>
            <div className="max-h-48 space-y-2 overflow-y-auto rounded-lg border border-line p-3">
              {options.topics.map((topic) => (
                <CheckboxField
                  key={topic.id}
                  name="topicIds"
                  value={topic.id}
                  label={topic.name}
                  defaultChecked={initial.topicIds.includes(topic.id)}
                />
              ))}
            </div>
          </fieldset>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="readMinutes">Menit baca</Label>
              <Input
                id="readMinutes"
                name="readMinutes"
                type="number"
                min={1}
                max={120}
                defaultValue={initial.readMinutes}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="publishedAt">Terbit</Label>
              <Input
                id="publishedAt"
                name="publishedAt"
                type="datetime-local"
                defaultValue={initial.publishedAt}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Gambar utama</Label>
            <SelectField
              name="coverId"
              defaultValue={initial.coverId}
              emptyLabel="Tanpa gambar"
              placeholder="Tanpa gambar"
              options={options.images.map((image) => ({ value: image.id, label: image.label }))}
            />
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Penanda</legend>
            <div className="space-y-2.5">
              <CheckboxField name="isBreaking" label="Breaking" defaultChecked={initial.isBreaking} />
              <CheckboxField name="isFeatured" label="Pilihan editor" defaultChecked={initial.isFeatured} />
              <CheckboxField name="isLive" label="Live" defaultChecked={initial.isLive} />
            </div>
          </fieldset>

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
