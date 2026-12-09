import Link from "next/link";
import type { Metadata } from "next";
import { connection } from "next/server";
import { getStrings } from "@/lib/settings";
import { ForgotPasswordForm } from "../components/password-forms";

export const instant = false;

export const metadata: Metadata = {
  title: "Lupa Kata Sandi",
  robots: { index: false, follow: false },
};

export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const strings = await getStrings();
  const params = await searchParams;
  const audienceValue = Array.isArray(params.audience) ? params.audience[0] : params.audience;
  const audience = audienceValue === "admin" ? "admin" : "users";
  const signInHref = audience === "admin" ? "/admin/login" : "/users/signin";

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

        <ForgotPasswordForm audience={audience} signInHref={signInHref} />

        <p className="px-6 text-center text-xs text-muted-foreground">
          {audience === "admin" ? (
            <>
              Pembaca?{" "}
              <Link
                href="/users/signin"
                className="font-medium text-foreground underline-offset-4 hover:underline"
              >
                Masuk di sini
              </Link>
              .
            </>
          ) : (
            <>
              Anggota redaksi?{" "}
              <Link
                href="/admin/login"
                className="font-medium text-foreground underline-offset-4 hover:underline"
              >
                Masuk ke panel
              </Link>
              .
            </>
          )}
        </p>
      </div>
    </div>
  );
}
