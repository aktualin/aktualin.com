"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signUpAction, type SignUpState } from "@/lib/auth/actions";

const initial: SignUpState = { status: "idle", message: null };

export function SignUpForm({ next }: { next?: string | null }) {
  const [state, action, pending] = useActionState(signUpAction, initial);

  return (
    <form action={action} className="space-y-4">
      {next ? <input type="hidden" name="next" value={next} /> : null}
      {/* Honeypot */}
      <div className="absolute -left-[9999px] top-auto h-0 w-0 overflow-hidden" aria-hidden="true">
        <label htmlFor="website">Website</label>
        <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>

      <div className="space-y-2">
        <Label htmlFor="name">Nama</Label>
        <Input id="name" name="name" type="text" autoComplete="name" required placeholder="Nama lengkap" />
      </div>

      <div className="space-y-2">
        <Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required placeholder="nama@email.com" />
      </div>

      <div className="space-y-2">
        <Label htmlFor="password">Kata sandi</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          placeholder="Minimal 8 karakter"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="confirm">Konfirmasi kata sandi</Label>
        <Input
          id="confirm"
          name="confirm"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          placeholder="Ulangi kata sandi"
        />
      </div>

      {state.message ? (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className={`rounded-lg border px-3 py-2 text-sm font-medium ${
            state.status === "error"
              ? "border-brand/30 bg-brand/5 text-brand"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          {state.message}
        </p>
      ) : null}

      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? "Membuat akun…" : "Daftar"}
      </Button>

      <p className="text-xs leading-relaxed text-ink-muted">
        Dengan mendaftar, Anda setuju menerima ringkasan artikel baru dari Aktualin. Anda bisa berhenti berlangganan kapan saja.
      </p>
    </form>
  );
}
