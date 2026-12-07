import "server-only";
import { cookies, headers } from "next/headers";
import {
  ACCESS_MAX_AGE_SECONDS,
  REFRESH_COOKIE,
  REFRESH_MAX_AGE_SECONDS,
  SESSION_COOKIE,
  signAccessToken,
  verifyAccessToken,
  type AccessClaims,
} from "./token";
import { issueRefreshToken, revokeRefreshToken } from "./refresh";

// Cookie plumbing for the page/action context. proxy.ts refreshes tokens on its
// own because it works with request/response cookies, not next/headers; the
// decision about who may see admin data lives in dal.ts.

export function accessCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: ACCESS_MAX_AGE_SECONDS,
  };
}

export function refreshCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    // The refresh token serves both /admin and /users, so it has to be sent on
    // both paths. It is httpOnly and short-lived on the access side; the durable
    // half rotates on every use and can be revoked.
    path: "/",
    maxAge: REFRESH_MAX_AGE_SECONDS,
  };
}

export interface IssuedSession {
  accessToken: string;
  refreshCookieValue: string;
}

// Mints both halves of a session without touching next/headers. The OAuth
// callback sets them on its redirect response directly, because a redirect
// issued from a route handler does not merge cookies written via cookies().
export async function issueSession(
  claims: AccessClaims,
  userAgent?: string | null,
): Promise<IssuedSession> {
  const [accessToken, refresh] = await Promise.all([
    signAccessToken(claims),
    issueRefreshToken(claims.sub, userAgent ?? undefined),
  ]);
  return { accessToken, refreshCookieValue: refresh.cookieValue };
}

export async function createSession(claims: AccessClaims) {
  const ua = (await headers()).get("user-agent");
  const [session, store] = await Promise.all([issueSession(claims, ua), cookies()]);
  store.set(SESSION_COOKIE, session.accessToken, accessCookieOptions());
  store.set(REFRESH_COOKIE, session.refreshCookieValue, refreshCookieOptions());
}

export async function destroySession() {
  const store = await cookies();
  await revokeRefreshToken(store.get(REFRESH_COOKIE)?.value);
  store.delete(SESSION_COOKIE);
  store.delete({ name: REFRESH_COOKIE, path: "/" });
  // Older deployments wrote the refresh cookie scoped to /admin; clear that too
  // so a stale copy cannot be replayed after logout.
  store.delete({ name: REFRESH_COOKIE, path: "/admin" });
}

export async function readAccessClaims(): Promise<AccessClaims | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifyAccessToken(token);
}
