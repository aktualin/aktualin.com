import type { Metadata } from "next";
import { connection } from "next/server";
import { getCurrentUser } from "@/lib/auth/dal";
import { AdminNav } from "./components/admin-nav";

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

  return (
    <div className="min-h-screen bg-surface-muted">
      <AdminNav name={user.name} role={user.role} />
      <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
    </div>
  );
}
