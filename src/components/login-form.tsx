"use client";

import { useActionState, useState } from "react";
import { cn } from "cn";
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
  FieldSeparator,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  oauthSignInAction,
  signInAction,
  type SignInState,
} from "@/lib/auth/actions";

export function LoginForm({
  audience,
  next,
  initialError,
  title = "Masuk ke panel redaksi",
  description = "Masuk dengan akun Apple atau Google Anda",
  forgotHref,
  registerHref,
  footer,
  ssoEnabled = true,
  className,
  ...props
}: React.ComponentProps<"div"> & {
  audience: "admin" | "users";
  next?: string | null;
  initialError?: string | null;
  title?: string;
  description?: string;
  forgotHref?: string;
  registerHref?: string;
  footer?: React.ReactNode;
  ssoEnabled?: boolean;
}) {
  const [state, action, pending] = useActionState(signInAction, {
    error: initialError ?? null,
  } satisfies SignInState);
  const [showPassword, setShowPassword] = useState(false);

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <Card>
        <CardHeader className="text-center">
          <CardTitle className="text-xl">{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent>
          <form action={action}>
            <input type="hidden" name="audience" value={audience} />
            {next ? <input type="hidden" name="next" value={next} /> : null}
            <FieldGroup>
              <Field>
                <Button
                  variant="outline"
                  type="submit"
                  name="provider"
                  value="apple"
                  formAction={oauthSignInAction}
                  formNoValidate
                  disabled={!ssoEnabled}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"
                      fill="currentColor"
                    />
                  </svg>
                  Masuk dengan Apple
                </Button>
                <Button
                  variant="outline"
                  type="submit"
                  name="provider"
                  value="google"
                  formAction={oauthSignInAction}
                  formNoValidate
                  disabled={!ssoEnabled}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      d="M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z"
                      fill="currentColor"
                    />
                  </svg>
                  Masuk dengan Google
                </Button>
              </Field>
              <FieldSeparator className="*:data-[slot=field-separator-content]:bg-card">
                Atau lanjutkan dengan
              </FieldSeparator>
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
              <Field>
                <div className="flex items-center justify-between gap-3">
                  <FieldLabel htmlFor="password">Kata sandi</FieldLabel>
                  {forgotHref ? (
                    <a
                      href={forgotHref}
                      className="text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                    >
                      Lupa kata sandi?
                    </a>
                  ) : null}
                </div>
                <div className="relative">
                  <Input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="••••••••"
                    className="pr-10"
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
              {state.error ? (
                <Field>
                  <FieldError>{state.error}</FieldError>
                </Field>
              ) : null}
              <Field>
                <Button type="submit" disabled={pending}>
                  {pending ? "Memeriksa…" : "Masuk"}
                </Button>
                <FieldDescription className="text-center">
                  {registerHref ? (
                    <>
                      Belum punya akun?{" "}
                      <a
                        href={registerHref}
                        className="font-medium text-foreground underline-offset-4 hover:underline"
                      >
                        Daftar
                      </a>
                    </>
                  ) : (
                    "Belum punya akun? Hubungi administrator."
                  )}
                </FieldDescription>
              </Field>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>

      {footer ?? (
        <FieldDescription className="px-6 text-center">
          Dengan melanjutkan, Anda menyetujui{" "}
          <a href="/halaman/syarat-ketentuan" className="underline-offset-4 hover:underline">
            Ketentuan Layanan
          </a>{" "}
          dan{" "}
          <a href="/halaman/kebijakan-privasi" className="underline-offset-4 hover:underline">
            Kebijakan Privasi
          </a>{" "}
          kami.
        </FieldDescription>
      )}
    </div>
  );
}
