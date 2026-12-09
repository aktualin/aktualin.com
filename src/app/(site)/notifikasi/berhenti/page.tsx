import type { Metadata } from "next";
import Link from "next/link";
import { MailX } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getStrings } from "@/lib/settings";

export const metadata: Metadata = {
  title: "Berhenti notifikasi artikel — Aktualin",
  robots: { index: false, follow: false },
};

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

export default async function ArticleNotifUnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ token }, strings] = await Promise.all([searchParams, getStrings()]);
  const value = first(token).trim();

  let valid = false;
  let email: string | null = null;
  if (value) {
    const user = await prisma.user.findFirst({
      where: { notifyToken: value, role: "CUSTOMER" },
      select: { id: true, email: true, notifyNewArticles: true },
    });
    if (user) {
      valid = true;
      email = user.email;
      if (user.notifyNewArticles) {
        await prisma.user.update({ where: { id: user.id }, data: { notifyNewArticles: false } });
      }
    }
  }

  return (
    <main className="mx-auto flex min-h-[60vh] w-full max-w-2xl flex-col items-center justify-center px-4 py-16">
      <div className="w-full rounded-2xl border border-line bg-surface p-8 text-center shadow-sm sm:p-12">
        <span
          className={`mx-auto flex size-12 items-center justify-center rounded-full ${
            valid ? "bg-emerald-50 text-emerald-600" : "bg-red-50 text-red-600"
          }`}
        >
          <MailX className="size-6" aria-hidden />
        </span>

        <h1 className="mt-5 font-serif text-2xl font-bold tracking-tight text-ink">
          Berhenti notifikasi artikel baru
        </h1>

        <p
          className={`mt-3 text-sm leading-relaxed ${valid ? "text-ink-soft" : "text-red-600"}`}
          role="status"
          aria-live="polite"
        >
          {valid
            ? "Anda tidak akan menerima email ringkasan artikel baru lagi."
            : "Tautan berhenti berlangganan tidak valid atau sudah tidak berlaku."}
        </p>

        {valid && email && <p className="mt-2 text-xs text-ink-muted">{email}</p>}

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/"
            className="inline-flex h-10 items-center justify-center rounded-lg bg-brand px-5 text-sm font-semibold text-white transition-colors hover:bg-brand-dark"
          >
            {strings["notFound.cta"]}
          </Link>
          <Link
            href="/users"
            className="inline-flex h-10 items-center justify-center rounded-lg border border-line px-5 text-sm font-semibold text-ink-soft transition-colors hover:border-brand hover:text-brand"
          >
            Kelola akun
          </Link>
        </div>
      </div>
    </main>
  );
}
