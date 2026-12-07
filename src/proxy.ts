import { NextResponse, type NextRequest } from "next/server";
import {
  ACCESS_MAX_AGE_SECONDS,
  REFRESH_COOKIE,
  REFRESH_MAX_AGE_SECONDS,
  SESSION_COOKIE,
  verifyAccessToken,
} from "@/lib/auth/token";
import { rotateRefreshToken } from "@/lib/auth/refresh";

// The gate AND the refresh point for the admin area.
//
// A valid access token passes straight through. An expired one is transparently
// re-minted from the refresh token here — the one place that can both read the
// request and write cookies onto the response — and the new access token is
// forwarded onto the request so the page that renders next already sees it.
// `requireRole`/`getCurrentUser` in src/lib/auth/dal.ts still make the real
// authorization decision on every page, action and route handler.

const isProd = process.env.NODE_ENV === "production";

function clearAndRedirect(request: NextRequest) {
  const login = new URL("/admin/login", request.url);
  const { pathname } = request.nextUrl;
  if (pathname !== "/admin") login.searchParams.set("next", pathname);
  const res = NextResponse.redirect(login);
  res.cookies.delete(SESSION_COOKIE);
  res.cookies.delete({ name: REFRESH_COOKIE, path: "/admin" });
  return res;
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // The login page and the logout action must stay reachable without a session.
  if (pathname === "/admin/login") return NextResponse.next();

  const access = request.cookies.get(SESSION_COOKIE)?.value;
  if (access && (await verifyAccessToken(access))) {
    return NextResponse.next();
  }

  // Access token missing or expired: try to rotate the refresh token.
  const refresh = request.cookies.get(REFRESH_COOKIE)?.value;
  if (!refresh) return clearAndRedirect(request);

  const rotated = await rotateRefreshToken(refresh, request.headers.get("user-agent"));
  if (!rotated) return clearAndRedirect(request);

  // Forward the fresh access token onto the request so the downstream render
  // reads it, and set both renewed cookies on the response for the browser.
  request.cookies.set(SESSION_COOKIE, rotated.accessToken);
  const res = NextResponse.next({ request });
  res.cookies.set(SESSION_COOKIE, rotated.accessToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: ACCESS_MAX_AGE_SECONDS,
  });
  res.cookies.set(REFRESH_COOKIE, rotated.refresh.cookieValue, {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/admin",
    maxAge: REFRESH_MAX_AGE_SECONDS,
  });
  return res;
}

export const config = {
  matcher: ["/admin/:path*"],
};
