import Link from "next/link";
import type { Metadata } from "next";
import { getStrings } from "@/lib/settings";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Masuk Redaksi",
  robots: { index: false, follow: false },
};

export default async function LoginPage() {
  const strings = await getStrings();

  return (
    <main className="flex min-h-screen items-center justify-center bg-surface-muted px-4">
      <div className="w-full max-w-sm rounded-xl border border-line bg-surface p-8 shadow-sm">
        <Link href="/" className="font-serif text-2xl font-bold tracking-tight">
          {strings["site.brand"]}
          <span className="text-brand">.</span>
        </Link>
        <h1 className="mt-6 text-lg font-semibold">Masuk ke panel redaksi</h1>
        <p className="mt-1 mb-6 text-sm text-ink-muted">
          Akun dikelola oleh administrator. Tidak ada pendaftaran mandiri.
        </p>
        <LoginForm />
      </div>
    </main>
  );
}
