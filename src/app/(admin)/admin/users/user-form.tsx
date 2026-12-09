"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CheckboxField, SelectField } from "../components/form-fields";
import { saveUserAction, type UserFormState } from "./actions";
import { MediaPickerField } from "../components/media/media-picker";

export interface UserValues {
  id?: string;
  name: string;
  email: string;
  title: string;
  bio: string;
  role: "ADMIN" | "WRITER" | "REVIEWER" | "CUSTOMER";
  avatarId: string | null;
  isActive: boolean;
  notifyNewArticles: boolean;
}

const initial: UserFormState = { error: null };

const ROLES: { value: UserValues["role"]; label: string }[] = [
  { value: "ADMIN", label: "Administrator" },
  { value: "WRITER", label: "Penulis" },
  { value: "REVIEWER", label: "Peninjau" },
  { value: "CUSTOMER", label: "Pembaca" },
];

export function UserForm({
  values,
  images,
}: {
  values: UserValues;
  images: { id: string; label: string; url?: string }[];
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
          <Label>Peran</Label>
          <SelectField
            name="role"
            required
            defaultValue={values.role}
            options={ROLES.map((role) => ({ value: role.value, label: role.label }))}
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="bio">Bio</Label>
        <Textarea id="bio" name="bio" rows={3} defaultValue={values.bio} />
      </div>

      <div className="space-y-2">
        <MediaPickerField
          name="avatarId"
          label="Foto"
          initialValue={values.avatarId ?? ""}
          initialLabel={images.find((image) => image.id === values.avatarId)?.label}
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
        <Label htmlFor="password">{isNew ? "Kata sandi" : "Kata sandi baru"}</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required={isNew}
          minLength={8}
          placeholder={isNew ? "Minimal 8 karakter" : "Kosongkan jika tidak diubah"}
        />
        <p className="text-xs text-ink-muted">
          {isNew
            ? "Kredensial disimpan oleh Supabase Auth. Sampaikan kata sandi ini ke pemilik akun."
            : "Mengisi kolom ini akan mengganti kata sandi dan mengeluarkan semua sesi lama."}
        </p>
      </div>

      <CheckboxField
        name="isActive"
        label="Akun aktif"
        description="Hanya akun aktif yang bisa masuk."
        defaultChecked={values.isActive}
      />

      {values.role === "CUSTOMER" && (
        <CheckboxField
          name="notifyNewArticles"
          label="Terima notifikasi artikel baru"
          description="Kirim ringkasan artikel baru ke email pembaca ini (digest harian)."
          defaultChecked={values.notifyNewArticles}
        />
      )}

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
