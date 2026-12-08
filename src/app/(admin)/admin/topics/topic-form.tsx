"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CheckboxField, SelectField } from "../components/form-fields";
import { saveTopicAction, type TopicFormState } from "./actions";
import { MediaPickerField } from "../components/media/media-picker";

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
  images: { id: string; label: string; url?: string }[];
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
          <MediaPickerField
            name="heroImageId"
            label="Gambar hero"
            initialValue={values.heroImageId ?? ""}
            initialLabel={images.find((image) => image.id === values.heroImageId)?.label}
            options={images.map((image) => ({
              id: image.id,
              kind: "IMAGE" as const,
              url: image.url ?? "",
              handle: image.label,
              alt: image.label,
              caption: null,
              credit: null,
              width: null,
              height: null,
            }))}
          />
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

      <CheckboxField
        name="isFeatured"
        label="Tampilkan di beranda"
        description="Masuk ke blok Topik Pilihan di halaman utama."
        defaultChecked={values.isFeatured}
      />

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
