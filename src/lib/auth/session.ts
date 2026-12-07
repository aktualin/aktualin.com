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

function accessCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: ACCESS_MAX_AGE_SECONDS,
  };
}

function refreshCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    // Only the admin area ever needs the refresh token, which keeps it off every
    // public request.
    path: "/admin",
    maxAge: REFRESH_MAX_AGE_SECONDS,
  };
}

export async function createSession(claims: AccessClaims) {
  const ua = (await headers()).get("user-agent");
  const [accessToken, refresh, store] = await Promise.all([
    signAccessToken(claims),
    issueRefreshToken(claims.sub, ua),
    cookies(),
  ]);

  store.set(SESSION_COOKIE, accessToken, accessCookieOptions());
  store.set(REFRESH_COOKIE, refresh.cookieValue, refreshCookieOptions());
}

export async function destroySession() {
  const store = await cookies();
  await revokeRefreshToken(store.get(REFRESH_COOKIE)?.value);
  store.delete(SESSION_COOKIE);
  store.delete({ name: REFRESH_COOKIE, path: "/admin" });
}

export async function readAccessClaims(): Promise<AccessClaims | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifyAccessToken(token);
}
