import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { supabasePublishableKey, supabaseUrl } from "@/lib/supabase/config";

// The gate AND the session-refresh point for the signed-in areas.
//
// Supabase Auth stores the session in cookies. This middleware is the only place
// that can both read the request and write cookies onto the response, so it is
// where an expired access token is exchanged for a fresh one. The real
// authorization decision (role, deactivation) still happens per request in
// src/lib/auth/dal.ts.

const PUBLIC_PATHS = new Set(["/admin/login", "/users/signin"]);

function signInPath(pathname: string) {
  return pathname.startsWith("/users") ? "/users/signin" : "/admin/login";
}

function redirectWith(path: string, request: NextRequest, base: NextResponse) {
  const res = NextResponse.redirect(new URL(path, request.url));
  // Preserve any refreshed/cleared auth cookies written by setAll below.
  for (const cookie of base.cookies.getAll()) res.cookies.set(cookie);
  return res;
}

export async function proxy(request: NextRequest) {
  const canonicalUrl = new URL(request.url);
  const forwardedProto = request.headers.get("x-forwarded-proto");
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const headerHost = request.headers.get("host")?.split(":")[0]?.trim();
  const host = (forwardedHost || headerHost || canonicalUrl.hostname).toLowerCase();
  const isLocalHost =
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1";

  if (!isLocalHost && (host === "www.aktualin.com" || (host === "aktualin.com" && forwardedProto === "http"))) {
    canonicalUrl.protocol = "https:";
    canonicalUrl.hostname = "aktualin.com";
    canonicalUrl.port = "";
    return NextResponse.redirect(canonicalUrl, 301);
  }

  const { pathname } = canonicalUrl;
  if (!pathname.startsWith("/admin") && !pathname.startsWith("/users")) {
    return NextResponse.next();
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(supabaseUrl(), supabasePublishableKey(), {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(items) {
        for (const { name, value } of items) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of items) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Sign-in pages stay reachable without a session, and an already signed-in
  // visitor is sent to the area they asked for.
  if (PUBLIC_PATHS.has(pathname)) {
    if (!user) return response;
    return redirectWith(signInPath(pathname) === "/users/signin" ? "/users" : "/admin", request, response);
  }

  if (!user) {
    const login = new URL(signInPath(pathname), request.url);
    if (pathname !== "/admin" && pathname !== "/users") {
      login.searchParams.set("next", pathname);
    }
    return redirectWith(`${login.pathname}${login.search}`, request, response);
  }

  return response;
}

export const config = {
  matcher: ["/:path*"],
};
