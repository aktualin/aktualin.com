import Link from "next/link";
import type { Metadata } from "next";
import { connection } from "next/server";
import { getStrings } from "@/lib/settings";
import { authErrorMessage } from "@/lib/auth/messages";
import { VercelSignInButton } from "../../components/vercel-sign-in-button";

export const instant = false;

export const metadata: Metadata = {
  title: "Masuk Redaksi",
  robots: { index: false, follow: false },
};

export default async function LoginPage({ searchParams }: PageProps<"/admin/login">) {
  await connection();
  const strings = await getStrings();
  const params = await searchParams;
  const error = authErrorMessage(
    Array.isArray(params.error) ? params.error[0] : params.error,
  );
  const next = Array.isArray(params.next) ? params.next[0] : params.next;

  return (
    <main className="flex min-h-screen items-center justify-center bg-surface-muted px-4">
      <div className="w-full max-w-sm rounded-xl border border-line bg-surface p-8 shadow-sm">
        <Link href="/" className="font-serif text-2xl font-bold tracking-tight">
          {strings["site.brand"]}
          <span className="text-brand">.</span>
        </Link>
        <h1 className="mt-6 text-lg font-semibold">Masuk ke panel redaksi</h1>
        <p className="mt-1 mb-6 text-sm text-ink-muted">
          Gunakan akun Vercel yang emailnya sudah terdaftar sebagai admin, penulis, atau
          peninjau.
        </p>

        {error && (
          <p
            role="alert"
            className="mb-4 rounded-lg border border-brand/30 bg-brand/5 px-3 py-2 text-sm font-medium text-brand"
          >
            {error}
          </p>
        )}

        <VercelSignInButton audience="admin" next={next} />

        <p className="mt-6 text-xs text-ink-muted">
          Pembaca?{" "}
          <Link href="/users/signin" className="font-medium text-ink underline-offset-2 hover:underline">
            Masuk di sini
          </Link>
          .
        </p>
      </div>
    </main>
  );
}
