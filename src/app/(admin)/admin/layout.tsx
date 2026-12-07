import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { getCurrentUser } from "@/lib/auth/dal";
import { isStaffRole } from "@/lib/auth/roles";
import { redirect } from "next/navigation";
import { Toaster } from "@/components/ui/sonner";
import { AdminShell } from "./components/admin-shell";
import { FlashToasts } from "./components/flash-toasts";

// The panel is entirely request-dependent and has no reader-facing shell worth
// prerendering, so let these segments block on the session read instead of
// wrapping every page in Suspense boundaries that exist only for the renderer.
export const instant = false;

export const metadata: Metadata = {
  title: "Panel Redaksi",
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  // `instant = false` only allows a segment to block; it does not make it
  // dynamic. This is the explicit opt-in to request-time rendering, which every
  // admin screen needs. Without it, the prerenderer rejects the client-side
  // randomness Radix uses to generate ids.
  await connection();

  const user = await getCurrentUser();
  // Reader accounts never render the editorial shell, even if they reach this
  // segment through a stale link.
  if (!isStaffRole(user.role)) redirect("/users");

  return (
    <AdminShell name={user.name} email={user.email} role={user.role}>
      {children}
      <Toaster position="top-center" />
      <Suspense fallback={null}>
        <FlashToasts />
      </Suspense>
    </AdminShell>
  );
}
