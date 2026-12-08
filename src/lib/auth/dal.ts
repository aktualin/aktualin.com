import "server-only";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import type { UserRole } from "@/generated/prisma/enums";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { homePathFor } from "./roles";

// The Data Access Layer. Every admin page, Server Action and Route Handler asks
// this module who is calling; nothing else is allowed to trust a cookie.
//
// Supabase Auth owns identity: `supabase.auth.getUser()` validates the session
// JWT against the auth server (not just the cookie). The `User` row is pure
// metadata keyed by the same UUID, so role, name and avatar live in Postgres
// while the credential and sessions live in `auth.users`.

export interface CurrentUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

async function lookupCurrentUser(): Promise<CurrentUser | null> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const profile = await prisma.user.findUnique({
    where: { id: user.id },
    select: { id: true, email: true, name: true, role: true, isActive: true },
  });

  // No metadata row (deleted by an admin) or a deactivated account means the
  // session is no longer welcome, even though Supabase still considers it valid.
  if (!profile || !profile.isActive) return null;

  return {
    id: profile.id,
    email: profile.email,
    name: profile.name,
    role: profile.role,
  };
}

// Same lookup, but without a redirect. Reader pages use this so they can send
// a signed-out visitor to /users/signin instead of the newsroom login.
export async function getOptionalUser(): Promise<CurrentUser | null> {
  return lookupCurrentUser();
}

export async function getCurrentUser(): Promise<CurrentUser> {
  const user = await lookupCurrentUser();
  if (!user) redirect("/admin/login");
  return user;
}

export async function requireRole(...roles: UserRole[]): Promise<CurrentUser> {
  const user = await getCurrentUser();
  // A reader who somehow lands on an editorial page goes back to their account
  // area instead of bouncing through /admin forever.
  if (!roles.includes(user.role)) redirect(homePathFor(user.role));
  return user;
}

// Route Handlers cannot redirect to a login form the way a page can, so they get
// a null instead of a thrown redirect.
export async function getApiUser(...roles: UserRole[]): Promise<CurrentUser | null> {
  const user = await lookupCurrentUser();
  if (!user) return null;
  return roles.length === 0 || roles.includes(user.role) ? user : null;
}

// Editors may draft and publish; reviewers may read everything and save. ADMIN
// additionally manages categories, topics, users and site settings.
export function canEditArticles(role: UserRole) {
  return role === "ADMIN" || role === "WRITER" || role === "REVIEWER";
}

export function isAdmin(role: UserRole) {
  return role === "ADMIN";
}
