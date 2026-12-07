import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/auth/token";

// Optimistic gate only. This verifies the token's signature and shape so an
// unauthenticated browser is sent to the login form before any admin page
// starts rendering, but it deliberately does not touch the database: proxy is
// not a session-management layer. `requireRole`/`getCurrentUser` in
// src/lib/auth/dal.ts make the real decision on every page, action and route
// handler.
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // The login page has to stay reachable without a session.
  if (pathname === "/admin/login") return NextResponse.next();

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const claims = token ? await verifySession(token) : null;

  if (!claims) {
    const login = new URL("/admin/login", request.url);
    if (pathname !== "/admin") login.searchParams.set("next", pathname);
    return NextResponse.redirect(login);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*"],
};
