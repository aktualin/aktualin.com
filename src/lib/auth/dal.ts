import "server-only";
import { cacheLife } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import type { UserRole } from "@/generated/prisma/enums";
import { readAccessClaims } from "./session";
import { homePathFor } from "./roles";

// The Data Access Layer. Every admin page, Server Action and Route Handler asks
// this module who is calling; nothing else is allowed to trust a cookie.
//
// It only ever reads the short-lived access token. When that token has expired,
// proxy.ts has already rotated the refresh token and written a fresh access
// cookie onto the forwarded request before this code runs, so a valid session
// never falls through to the login redirect here.

export interface CurrentUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

async function lookupCurrentUser(): Promise<CurrentUser | null> {
  "use cache: private";
  cacheLife("minutes");

  const claims = await readAccessClaims();
  if (!claims) return null;

  const user = await prisma.user.findUnique({
    where: { id: claims.sub },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      isActive: true,
      sessionVersion: true,
    },
  });

  // A missing row, a deactivated account or a bumped sessionVersion all mean the
  // token is no longer good, even if it has not expired yet.
  if (!user || !user.isActive || user.sessionVersion !== claims.v) return null;

  return { id: user.id, email: user.email, name: user.name, role: user.role };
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
