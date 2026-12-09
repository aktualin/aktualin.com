import Link from "next/link";
import type { Metadata } from "next";
import { connection } from "next/server";
import { getStrings } from "@/lib/settings";
import { LoginForm } from "@/components/login-form";

export const instant = false;

export const metadata: Metadata = {
  title: "Masuk Akun Pembaca",
  robots: { index: false, follow: false },
};

const ERROR_MESSAGES: Record<string, string> = {
  oauth: "Masuk dengan Google atau Apple gagal atau dibatalkan.",
  auth: "Tautan masuk tidak valid atau sudah kedaluwarsa. Coba lagi.",
  inactive: "Akun ini sedang dinonaktifkan.",
  noaccount: "Akun ini belum terdaftar. Silakan daftar terlebih dahulu.",
};

export default async function UserSignInPage({ searchParams }: PageProps<"/users/signin">) {
  await connection();
  const strings = await getStrings();
  const params = await searchParams;
  const next = Array.isArray(params.next) ? params.next[0] : params.next;
  const errorKey = Array.isArray(params.error) ? params.error[0] : params.error;
  const registerHref = next
    ? `/users/daftar?next=${encodeURIComponent(next)}`
    : "/users/daftar";

  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-6 bg-muted p-6 md:p-10">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <Link
          href="/"
          className="flex items-center gap-2 self-center font-serif text-2xl font-bold tracking-tight"
        >
          {strings["site.brand"]}
          <span className="text-brand">.</span>
        </Link>

        <LoginForm
          audience="users"
          next={next}
          initialError={errorKey ? (ERROR_MESSAGES[errorKey] ?? null) : null}
          title="Masuk ke akun pembaca"
          description="Masuk dengan email dan kata sandi akun pembaca Anda."
          ssoEnabled={false}
          forgotHref="/lupa-sandi?audience=users"
          registerHref={registerHref}
          footer={
            <p className="px-6 text-center text-xs text-muted-foreground">
              Anggota redaksi?{" "}
              <Link
                href="/admin/login"
                className="font-medium text-foreground underline-offset-4 hover:underline"
              >
                Masuk ke panel
              </Link>
              .
            </p>
          }
        />
      </div>
    </div>
  );
}
