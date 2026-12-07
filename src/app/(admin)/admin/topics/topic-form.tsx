"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { saveTopicAction, type TopicFormState } from "./actions";

export interface TopicValues {
  id?: string;
  name: string;
  slug: string;
  tagline: string;
  description: string;
  heroImageId: string | null;
  accentColor: string;
  isFeatured: boolean;
  order: number;
}

const initial: TopicFormState = { error: null };

export function TopicForm({
  values,
  images,
}: {
  values: TopicValues;
  images: { id: string; label: string }[];
}) {
  const [state, action, pending] = useActionState(saveTopicAction, initial);
  const [color, setColor] = useState(values.accentColor);

  return (
    <form action={action} className="space-y-5">
      {values.id && <input type="hidden" name="id" value={values.id} />}

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="name">Nama</Label>
          <Input id="name" name="name" defaultValue={values.name} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="slug">Slug</Label>
          <Input id="slug" name="slug" defaultValue={values.slug} placeholder="otomatis dari nama" />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="tagline">Tagline</Label>
        <Input id="tagline" name="tagline" defaultValue={values.tagline} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="description">Deskripsi</Label>
        <Textarea id="description" name="description" rows={3} defaultValue={values.description} />
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="heroImageId">Gambar hero</Label>
          <select
            id="heroImageId"
            name="heroImageId"
            defaultValue={values.heroImageId ?? ""}
            className="h-9 w-full rounded-md border border-line-strong bg-surface px-3 text-sm outline-none focus:border-ink"
          >
            <option value="">— Tanpa gambar —</option>
            {images.map((image) => (
              <option key={image.id} value={image.id}>
                {image.label}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="order">Urutan</Label>
          <Input id="order" name="order" type="number" min={0} defaultValue={values.order} />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="accentColor">Warna aksen</Label>
        <div className="flex items-center gap-3">
          <input
            type="color"
            value={color}
            onChange={(event) => setColor(event.target.value)}
            className="h-9 w-12 cursor-pointer rounded border border-line-strong bg-surface"
            aria-label="Pilih warna"
          />
          <Input
            id="accentColor"
            name="accentColor"
            value={color}
            onChange={(event) => setColor(event.target.value)}
            className="w-40 font-mono"
          />
        </div>
      </div>

      <label className="flex items-center gap-2 text-sm font-medium text-ink-soft">
        <input
          type="checkbox"
          name="isFeatured"
          defaultChecked={values.isFeatured}
          className="size-4 rounded border-line-strong"
        />
        Tampilkan di beranda (Topik Pilihan)
      </label>

      {state.error && (
        <p role="alert" className="text-sm font-medium text-brand">
          {state.error}
        </p>
      )}

      <Button type="submit" disabled={pending}>
        {pending ? "Menyimpan…" : "Simpan"}
      </Button>
    </form>
  );
}
