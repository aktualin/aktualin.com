import { connection } from "next/server";

export const instant = false;

import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getOptionalUser } from "@/lib/auth/dal";
import { isStaffRole } from "@/lib/auth/roles";
import { prisma } from "@/lib/prisma";
import { createNotifyToken } from "@/lib/reader-notifications/token";
import { setArticleNotificationAction, userLogoutAction } from "./actions";

export const metadata: Metadata = {
  title: "Akun Saya",
  robots: { index: false, follow: false },
};

function fmtDate(value: Date | null) {
  if (!value) return "Belum pernah";
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(value);
}

export default async function AccountPage({ searchParams }: PageProps<"/users">) {
  await connection();

  const user = await getOptionalUser();
  if (!user) redirect("/users/signin?next=/users");
  if (isStaffRole(user.role)) redirect("/admin");

  const params = await searchParams;
  const notif = Array.isArray(params.notif) ? params.notif[0] : params.notif;

  const profile = await prisma.user.findUnique({
    where: { id: user.id },
    select: { notifyNewArticles: true, lastArticleDigestAt: true, notifyToken: true },
  });

  // Backfill token for older accounts.
  if (profile && !profile.notifyToken) {
    await prisma.user.update({ where: { id: user.id }, data: { notifyToken: createNotifyToken() } });
  }

  const enabled = profile?.notifyNewArticles ?? true;

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-lg flex-col justify-center px-4 py-16">
      <div className="rounded-xl border border-line bg-surface p-8 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-ink-muted">
          Akun pembaca
        </p>
        <h1 className="mt-2 font-serif text-2xl font-bold">{user.name}</h1>
        <p className="mt-1 text-sm text-ink-muted">{user.email}</p>

        {notif && (
          <p className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800" role="status">
            {notif === "on" ? "Notifikasi artikel baru diaktifkan." : "Notifikasi artikel baru dimatikan."}
          </p>
        )}

        <dl className="mt-6 space-y-2 border-t border-line pt-6 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-ink-muted">Peran</dt>
            <dd className="font-medium">Pembaca</dd>
          </div>
        </dl>

        <div id="notifikasi" className="mt-6 scroll-mt-24 border-t border-line pt-6">
          <h2 className="text-sm font-semibold">Notifikasi email</h2>
          <p className="mt-1 text-sm text-ink-muted">
            {enabled
              ? "Anda akan menerima ringkasan artikel baru setiap pagi."
              : "Notifikasi artikel baru sedang dimatikan."}
          </p>
          <p className="mt-2 text-xs text-ink-muted">
            Ringkasan terakhir: {fmtDate(profile?.lastArticleDigestAt ?? null)}
          </p>
          <form action={setArticleNotificationAction} className="mt-4">
            <input type="hidden" name="notify" value={enabled ? "0" : "1"} />
            <button
              type="submit"
              className="rounded-lg border border-line px-4 py-2 text-sm font-semibold text-ink transition hover:bg-surface-muted"
            >
              {enabled ? "Matikan notifikasi" : "Aktifkan notifikasi"}
            </button>
          </form>
        </div>

        <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-line pt-6">
          <Link href="/" className="text-sm font-medium text-ink underline-offset-2 hover:underline">
            Kembali ke beranda
          </Link>
          <form action={userLogoutAction} className="ml-auto">
            <button
              type="submit"
              className="rounded-lg border border-line px-4 py-2 text-sm font-semibold text-ink transition hover:bg-surface-muted"
            >
              Keluar
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
