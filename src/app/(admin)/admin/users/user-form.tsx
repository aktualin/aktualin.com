"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CheckboxField, SelectField } from "../components/form-fields";
import { saveUserAction, type UserFormState } from "./actions";

export interface UserValues {
  id?: string;
  name: string;
  email: string;
  title: string;
  bio: string;
  role: "ADMIN" | "WRITER" | "REVIEWER" | "CUSTOMER";
  avatarId: string | null;
  isActive: boolean;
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
        <Label>Foto</Label>
        <SelectField
          name="avatarId"
          defaultValue={values.avatarId ?? ""}
          emptyLabel="— Tanpa foto —"
          placeholder="— Tanpa foto —"
          options={images.map((image) => ({ value: image.id, label: image.label }))}
        />
      </div>

      <div className="rounded-lg border border-line bg-surface-muted px-4 py-3 text-xs text-ink-muted">
        {isNew ? (
          <>
            Tidak ada kata sandi. Setelah disimpan, orang ini masuk lewat{" "}
            <strong className="text-ink">Sign in with Vercel</strong> memakai email di
            atas; akun akan tertaut otomatis pada login pertama.
          </>
        ) : (
          <>
            Login memakai <strong className="text-ink">Sign in with Vercel</strong>. Mengubah
            peran atau menonaktifkan akun akan langsung mencabut semua sesi aktifnya.
          </>
        )}
      </div>

      <CheckboxField
        name="isActive"
        label="Akun aktif"
        description="Hanya akun aktif yang bisa masuk ke panel."
        defaultChecked={values.isActive}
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
