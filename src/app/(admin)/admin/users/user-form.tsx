"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { saveUserAction, type UserFormState } from "./actions";

export interface UserValues {
  id?: string;
  name: string;
  email: string;
  title: string;
  bio: string;
  role: "ADMIN" | "WRITER" | "REVIEWER";
  avatarId: string | null;
  isActive: boolean;
}

const initial: UserFormState = { error: null };

const ROLES: { value: UserValues["role"]; label: string }[] = [
  { value: "ADMIN", label: "Administrator" },
  { value: "WRITER", label: "Penulis" },
  { value: "REVIEWER", label: "Peninjau" },
];

export function UserForm({
  values,
  images,
}: {
  values: UserValues;
  images: { id: string; label: string }[];
}) {
  const [state, action, pending] = useActionState(saveUserAction, initial);
  const isNew = !values.id;

  return (
    <form action={action} className="space-y-5">
      {values.id && <input type="hidden" name="id" value={values.id} />}

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="name">Nama</Label>
          <Input id="name" name="name" defaultValue={values.name} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input id="email" name="email" type="email" defaultValue={values.email} required />
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="title">Jabatan / byline</Label>
          <Input id="title" name="title" defaultValue={values.title} placeholder="Koresponden Politik" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="role">Peran</Label>
          <select
            id="role"
            name="role"
            defaultValue={values.role}
            className="h-9 w-full rounded-md border border-line-strong bg-surface px-3 text-sm outline-none focus:border-ink"
          >
            {ROLES.map((role) => (
              <option key={role.value} value={role.value}>
                {role.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="bio">Bio</Label>
        <Textarea id="bio" name="bio" rows={3} defaultValue={values.bio} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="avatarId">Foto</Label>
        <select
          id="avatarId"
          name="avatarId"
          defaultValue={values.avatarId ?? ""}
          className="h-9 w-full rounded-md border border-line-strong bg-surface px-3 text-sm outline-none focus:border-ink"
        >
          <option value="">— Tanpa foto —</option>
          {images.map((image) => (
            <option key={image.id} value={image.id}>
              {image.label}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-2">
        <Label htmlFor="password">{isNew ? "Kata sandi" : "Kata sandi baru"}</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required={isNew}
          placeholder={isNew ? "Minimal 10 karakter" : "Kosongkan jika tidak diubah"}
        />
        <p className="text-xs text-ink-muted">
          {isNew
            ? "Akun baru butuh kata sandi (minimal 10 karakter)."
            : "Mengganti kata sandi akan mencabut semua sesi aktif pengguna ini."}
        </p>
      </div>

      <label className="flex items-center gap-2 text-sm font-medium text-ink-soft">
        <input
          type="checkbox"
          name="isActive"
          defaultChecked={values.isActive}
          className="size-4 rounded border-line-strong"
        />
        Akun aktif (boleh masuk)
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
