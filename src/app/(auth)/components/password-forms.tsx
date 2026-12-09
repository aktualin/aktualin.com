"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { EyeIcon, EyeOffIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  requestPasswordResetAction,
  resetPasswordAction,
  type PasswordResetState,
} from "@/lib/auth/actions";

const initial: PasswordResetState = { status: "idle", message: null };

export function ForgotPasswordForm({
  audience,
  signInHref,
}: {
  audience: "admin" | "users";
  signInHref: string;
}) {
  const [state, action, pending] = useActionState(requestPasswordResetAction, initial);

  return (
    <Card>
      <CardHeader className="text-center">
        <CardTitle className="text-xl">Lupa kata sandi</CardTitle>
        <CardDescription>
          Masukkan email akun Anda. Kami akan mengirim tautan untuk mengatur ulang kata sandi.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={action}>
          <input type="hidden" name="audience" value={audience} />
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="email">Email</FieldLabel>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="nama@email.com"
                required
              />
            </Field>
            {state.message ? (
              <Field>
                {state.status === "error" ? (
                  <FieldError>{state.message}</FieldError>
                ) : (
                  <p
                    role="status"
                    className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
                  >
                    {state.message}
                  </p>
                )}
              </Field>
            ) : null}
            <Field>
              <Button type="submit" disabled={pending}>
                {pending ? "Mengirim…" : "Kirim tautan reset"}
              </Button>
              <FieldDescription className="text-center">
                Ingat kata sandi?{" "}
                <Link href={signInHref} className="font-medium text-foreground underline-offset-4 hover:underline">
                  Masuk
                </Link>
              </FieldDescription>
            </Field>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}

export function ResetPasswordForm({ audience }: { audience: "admin" | "users" }) {
  const [state, action, pending] = useActionState(resetPasswordAction, initial);
  const [showPassword, setShowPassword] = useState(false);

  return (
    <Card>
      <CardHeader className="text-center">
        <CardTitle className="text-xl">Atur kata sandi baru</CardTitle>
        <CardDescription>Pilih kata sandi baru untuk akun Anda.</CardDescription>
      </CardHeader>
      <CardContent>
        <form action={action}>
          <input type="hidden" name="audience" value={audience} />
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="password">Kata sandi baru</FieldLabel>
              <div className="relative">
                <Input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Minimal 8 karakter"
                  className="pr-10"
                  minLength={8}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                  aria-pressed={showPassword}
                  className="absolute inset-y-0 right-0 flex items-center justify-center px-3 text-muted-foreground transition-colors hover:text-foreground focus-visible:text-foreground focus-visible:outline-none"
                >
                  {showPassword ? (
                    <EyeOffIcon className="size-4" aria-hidden="true" />
                  ) : (
                    <EyeIcon className="size-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </Field>
            <Field>
              <FieldLabel htmlFor="confirm">Konfirmasi kata sandi</FieldLabel>
              <Input
                id="confirm"
                name="confirm"
                type="password"
                autoComplete="new-password"
                placeholder="Ulangi kata sandi baru"
                minLength={8}
                required
              />
            </Field>
            {state.status === "error" && state.message ? (
              <Field>
                <FieldError>{state.message}</FieldError>
              </Field>
            ) : null}
            <Field>
              <Button type="submit" disabled={pending}>
                {pending ? "Menyimpan…" : "Simpan kata sandi"}
              </Button>
            </Field>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}
