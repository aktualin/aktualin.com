import { connection } from "next/server";

export const instant = false;

import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getOptionalUser } from "@/lib/auth/dal";
import { isStaffRole } from "@/lib/auth/roles";
import { userLogoutAction } from "./actions";

export const metadata: Metadata = {
  title: "Akun Saya",
  robots: { index: false, follow: false },
};

export default async function AccountPage() {
  await connection();

  const user = await getOptionalUser();
  if (!user) redirect("/users/signin?next=/users");
  if (isStaffRole(user.role)) redirect("/admin");

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-lg flex-col justify-center px-4 py-16">
      <div className="rounded-xl border border-line bg-surface p-8 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-ink-muted">
          Akun pembaca
        </p>
        <h1 className="mt-2 font-serif text-2xl font-bold">{user.name}</h1>
        <p className="mt-1 text-sm text-ink-muted">{user.email}</p>

        <dl className="mt-6 space-y-2 border-t border-line pt-6 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-ink-muted">Peran</dt>
            <dd className="font-medium">Pembaca</dd>
          </div>
        </dl>

        <div className="mt-8 flex flex-wrap items-center gap-3">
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
