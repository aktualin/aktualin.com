import Link from "next/link";
import type { Metadata } from "next";
import { connection } from "next/server";
import { getStrings } from "@/lib/settings";
import { SignUpForm } from "../../components/sign-up-form";

export const instant = false;

export const metadata: Metadata = {
  title: "Daftar Akun Pembaca",
  robots: { index: false, follow: false },
};

export default async function UserSignUpPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const strings = await getStrings();
  const params = await searchParams;
  const next = Array.isArray(params.next) ? params.next[0] : params.next;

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

        <div className="rounded-xl border bg-card p-6 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            Akun pembaca
          </p>
          <h1 className="mt-2 text-xl font-semibold tracking-tight">Buat akun baru</h1>
          <p className="mt-1 mb-6 text-sm text-muted-foreground">
            Daftar gratis untuk mendapatkan ringkasan artikel baru setiap pagi.
          </p>

          <SignUpForm next={next} />
        </div>

        <p className="px-6 text-center text-xs text-muted-foreground">
          Sudah punya akun?{" "}
          <Link
            href={next ? `/users/signin?next=${encodeURIComponent(next)}` : "/users/signin"}
            className="font-medium text-foreground underline-offset-4 hover:underline"
          >
            Masuk
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
