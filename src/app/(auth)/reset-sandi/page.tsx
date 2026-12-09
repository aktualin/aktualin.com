import Link from "next/link";
import type { Metadata } from "next";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getStrings } from "@/lib/settings";
import { getOptionalUser } from "@/lib/auth/dal";
import { isStaffRole } from "@/lib/auth/roles";
import { ResetPasswordForm } from "../components/password-forms";

export const instant = false;

export const metadata: Metadata = {
  title: "Atur Kata Sandi Baru",
  robots: { index: false, follow: false },
};

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const [strings, params, user] = await Promise.all([
    getStrings(),
    searchParams,
    getOptionalUser(),
  ]);

  const audienceValue = Array.isArray(params.audience) ? params.audience[0] : params.audience;
  const audience = audienceValue === "admin" ? "admin" : "users";

  if (!user) {
    redirect(audience === "admin" ? "/admin/login?error=auth" : "/users/signin?error=auth");
  }
  if (audience === "admin" && !isStaffRole(user.role)) {
    redirect("/users");
  }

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

        <ResetPasswordForm audience={audience} />

        <p className="px-6 text-center text-xs text-muted-foreground">
          <Link
            href={audience === "admin" ? "/admin/login" : "/users/signin"}
            className="font-medium text-foreground underline-offset-4 hover:underline"
          >
            Kembali ke halaman masuk
          </Link>
        </p>
      </div>
    </div>
  );
}
