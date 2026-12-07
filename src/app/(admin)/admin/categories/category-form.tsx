"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { saveCategoryAction, type CategoryFormState } from "./actions";

export interface CategoryValues {
  id?: string;
  name: string;
  slug: string;
  description: string;
  parentId: string | null;
  order: number;
  isActive: boolean;
}

const initial: CategoryFormState = { error: null };

export function CategoryForm({
  values,
  parents,
}: {
  values: CategoryValues;
  parents: { id: string; name: string }[];
}) {
  const [state, action, pending] = useActionState(saveCategoryAction, initial);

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
          <Input
            id="slug"
            name="slug"
            defaultValue={values.slug}
            placeholder="dibuat otomatis dari nama"
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="description">Deskripsi</Label>
        <Textarea id="description" name="description" rows={2} defaultValue={values.description} />
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="parentId">Induk</Label>
          <select
            id="parentId"
            name="parentId"
            defaultValue={values.parentId ?? ""}
            className="h-9 w-full rounded-md border border-line-strong bg-surface px-3 text-sm outline-none focus:border-ink"
          >
            <option value="">— Kategori utama —</option>
            {parents
              .filter((p) => p.id !== values.id)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="order">Urutan</Label>
          <Input id="order" name="order" type="number" min={0} defaultValue={values.order} />
        </div>
      </div>

      <label className="flex items-center gap-2 text-sm font-medium text-ink-soft">
        <input
          type="checkbox"
          name="isActive"
          defaultChecked={values.isActive}
          className="size-4 rounded border-line-strong"
        />
        Tampil di situs
      </label>

      {state.error && (
        <p role="alert" className="text-sm font-medium text-brand">
          {state.error}
        </p>
      )}

      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Menyimpan…" : "Simpan"}
        </Button>
      </div>
    </form>
  );
}
