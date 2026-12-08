"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import Link from "next/link";
import Image from "next/image";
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
import { deriveKeywords } from "@/lib/seo-text";
import {
  previewArticleAction,
  saveArticleAction,
  type ArticleFormState,
} from "@/app/(admin)/admin/actions";
import type { ArticleFormat, ArticleStatus } from "@/generated/prisma/enums";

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
  format: ArticleFormat;
  readMinutes: number;
  publishedAt: string;
  coverId: string;
  topicIds: string[];
  isBreaking: boolean;
  isFeatured: boolean;
  isLive: boolean;
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string;
  canonicalUrl: string;
  socialImageId: string;
  noIndex: boolean;
}

export interface ArticleEditorOptions {
  categories: { id: string; name: string }[];
  authors: { id: string; name: string }[];
  topics: { id: string; name: string }[];
  images: { id: string; handle: string; label: string; url?: string }[];
}

const STATUS_OPTIONS: { value: ArticleStatus; label: string }[] = [
  { value: "DRAFT", label: "Draf" },
  { value: "IN_REVIEW", label: "Ditinjau" },
  { value: "PUBLISHED", label: "Terbit" },
  { value: "ARCHIVED", label: "Arsip" },
];

const FORMAT_OPTIONS: { value: ArticleFormat; label: string }[] = [
  { value: "STANDARD", label: "Artikel" },
  { value: "PHOTO", label: "Foto" },
  { value: "VIDEO", label: "Video" },
  { value: "INFOGRAPHIC", label: "Infografis" },
  { value: "COLUMN", label: "Kolom" },
];

function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90);
}

// Mimics what a reader sees in Google search results, using the final title and
// description the site will publish for this article.
function GoogleSearchPreview({
  title,
  seoTitle,
  description,
  slug,
}: {
  title: string;
  seoTitle: string;
  description: string;
  slug: string;
}) {
  const displayTitle = seoTitle.trim() || title.trim();
  return (
    <div className="rounded-lg border border-line bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2.5 text-xs text-ink-muted">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand text-[10px] font-bold text-white">
          A
        </span>
        <span className="leading-tight">
          <span className="block text-ink">aktualin.com</span>
          <span>› artikel › {slug}</span>
        </span>
      </div>
      <p className="mt-3 text-xl font-medium leading-6 text-blue-700">{displayTitle}</p>
      {description.trim() && (
        <p className="mt-1 text-sm leading-5 text-ink-soft">{description.trim()}</p>
      )}
    </div>
  );
}

// Mimics a WhatsApp / social link preview card, i.e. what the reader sees before
// the URL is even opened. Uses the resolved social image (or cover) in 1.91:1.
function SocialSharePreview({
  title,
  description,
  imageUrl,
}: {
  title: string;
  description: string;
  imageUrl?: string | null;
}) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-line bg-surface-muted p-3">
      <div className="relative h-20 w-32 shrink-0 overflow-hidden rounded-md border border-line bg-surface">
        {imageUrl ? (
          <Image src={imageUrl} alt="" fill className="object-cover" sizes="96px" />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center bg-line text-xs text-ink-muted">
            Tanpa gambar
          </div>
        )}
      </div>
      <div className="min-w-0 text-xs">
        <p className="font-bold uppercase tracking-wide text-ink-muted">Aktualin</p>
        <p className="mt-0.5 line-clamp-2 font-semibold text-ink">{title}</p>
        {description.trim() && <p className="mt-0.5 line-clamp-3 text-ink-muted">{description.trim()}</p>}
      </div>
    </div>
  );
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

  const [summary, setSummary] = useState(initial.summary);

  const [title, setTitle] = useState(initial.title);
  const [slug, setSlug] = useState(initial.slug);
  const [slugTouched, setSlugTouched] = useState(Boolean(initial.id));
  const [content, setContent] = useState(initial.content);
  const [preview, setPreview] = useState<Root | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [isPreviewPending, startPreview] = useTransition();
  const [mediaHandle, setMediaHandle] = useState(options.images[0]?.handle ?? "");
  const [seoTitle, setSeoTitle] = useState(initial.seoTitle);
  const [seoDescription, setSeoDescription] = useState(initial.seoDescription);
  const [seoKeywords, setSeoKeywords] = useState(initial.seoKeywords);
  const [canonicalUrl, setCanonicalUrl] = useState(initial.canonicalUrl);
  const [socialImageId, setSocialImageId] = useState(initial.socialImageId);
  const [noIndex, setNoIndex] = useState(initial.noIndex);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  // "Buat otomatis" fills the keyword field from the current headline, summary,
  // category and the topics the writer ticked. Pure helper, no server round trip.
  function fillKeywordsFromContent() {
    const topicIds = Array.from(
      formRef.current?.querySelectorAll<HTMLInputElement>('input[name="topicIds"]') ?? [],
    )
      .filter((input) => input.checked)
      .map((input) => input.value);
    const categoryId = formRef.current?.querySelector<HTMLInputElement>('input[name="categoryId"]')
      ?.value;
    const category = options.categories.find((item) => item.id === categoryId);

    setSeoKeywords(
      deriveKeywords({
        title: title.trim(),
        summary: summary.trim(),
        category: category?.name ?? null,
        topics: options.topics.filter((topic) => topicIds.includes(topic.id)).map((topic) => topic.name),
        limit: 12,
      }).join(", "),
    );
  }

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
    <form ref={formRef} action={formAction} className="space-y-6">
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

          <div className="space-y-4 rounded-xl border border-line bg-surface p-5">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-muted">
              SEO &amp; pratinjau berbagi
            </h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="seoTitle">Judul SEO</Label>
                  <span className="text-xs text-ink-muted">
                    {seoTitle.length}/70
                  </span>
                </div>
                <Input
                  id="seoTitle"
                  name="seoTitle"
                  value={seoTitle}
                  onChange={(event) => setSeoTitle(event.target.value)}
                  maxLength={70}
                  placeholder={title}
                  className="text-lg font-semibold"
                />
                <p className="text-xs text-ink-muted">
                  Dipakai Google, WhatsApp dan Twitter. Kosongkan untuk memakai judul asli.
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="canonicalUrl">URL kanonik</Label>
                <Input
                  id="canonicalUrl"
                  name="canonicalUrl"
                  value={canonicalUrl}
                  onChange={(event) => setCanonicalUrl(event.target.value)}
                  placeholder={`/artikel/${slug}`}
                  className="font-mono text-sm"
                />
                <p className="text-xs text-ink-muted">
                  Kosongkan untuk URL bawaan ({`/artikel/${slug}`}).
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="seoDescription">Deskripsi meta</Label>
                <span className="text-xs text-ink-muted">
                  {seoDescription.length}/200
                </span>
              </div>
              <Textarea
                id="seoDescription"
                name="seoDescription"
                value={seoDescription}
                onChange={(event) => setSeoDescription(event.target.value)}
                rows={3}
                maxLength={200}
                placeholder={summary}
              />
              <p className="text-xs text-ink-muted">
                Ringkasan untuk Google dan WhatsApp. Kosongkan untuk memakai ringkasan artikel.
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="seoKeywords">Kata kunci</Label>
              <div className="flex gap-2">
                <Input
                  id="seoKeywords"
                  name="seoKeywords"
                  value={seoKeywords}
                  onChange={(event) => setSeoKeywords(event.target.value)}
                  placeholder="Otomatis dari judul & konten"
                />
                <Button type="button" variant="outline" size="sm" onClick={fillKeywordsFromContent}>
                  Buat otomatis
                </Button>
              </div>
              <p className="text-xs text-ink-muted">
                Dipisah koma. Kosongkan untuk menurunkan otomatis dari topik, kategori dan judul.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Gambar sosial</Label>
                <SelectField
                  name="socialImageId"
                  defaultValue={socialImageId}
                  emptyLabel="Gunakan gambar utama"
                  placeholder="Tanpa gambar"
                  options={options.images.map((image) => ({
                    value: image.id,
                    label: image.label,
                  }))}
                />
                <p className="text-xs text-ink-muted">
                  Pratinjau WhatsApp memakai 1.91:1 (ideal 1200×630). Kosongkan untuk memakai gambar utama.
                </p>
              </div>
              <div className="space-y-2">
                <CheckboxField
                  name="noIndex"
                  label="Jangan indeksasi"
                  description="Menyembunyikan artikel dari mesin pencari dan dari sitemap."
                  defaultChecked={noIndex}
                />
              </div>
            </div>

            <Separator />

            <div className="grid gap-4 lg:grid-cols-2">
              <GoogleSearchPreview
                title={title}
                seoTitle={seoTitle}
                description={seoDescription || summary}
                slug={slug}
              />
              <SocialSharePreview
                title={seoTitle || title}
                description={seoDescription || summary}
                imageUrl={
                  options.images.find((image) => image.id === socialImageId)?.url ??
                  options.images.find((image) => image.id === initial.coverId)?.url ??
                  null
                }
              />
            </div>
          </div>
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
            <Label>Format artikel</Label>
            <SelectField
              name="format"
              required
              defaultValue={initial.format}
              options={FORMAT_OPTIONS.map((option) => ({
                value: option.value,
                label: option.label,
              }))}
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
