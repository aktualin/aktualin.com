import { NextResponse, type NextRequest } from "next/server";
import {
  OAUTH_AUDIENCE_COOKIE,
  OAUTH_COOKIE_MAX_AGE,
  OAUTH_COOKIE_PATH,
  OAUTH_NEXT_COOKIE,
  OAUTH_NONCE_COOKIE,
  OAUTH_STATE_COOKIE,
  OAUTH_VERIFIER_COOKIE,
  authorizeUrl,
  pkceChallenge,
  randomToken,
  resolveOrigin,
  type AuthAudience,
} from "@/lib/auth/vercel";

function safeNext(value: string | null, audience: AuthAudience) {
  if (!value) return null;
  // Only same-site relative paths; never an open redirect.
  if (!value.startsWith("/") || value.startsWith("//")) return null;
  if (value.startsWith("/admin/login") || value.startsWith("/users/signin")) return null;
  if (audience === "admin" && !value.startsWith("/admin")) return null;
  if (audience === "users" && value.startsWith("/admin")) return null;
  return value;
}

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: OAUTH_COOKIE_PATH,
    maxAge,
  };
}

export async function GET(request: NextRequest) {
  const origin = resolveOrigin(request.nextUrl.origin);
  if (!origin) {
    return NextResponse.redirect(new URL("/admin/login?error=origin", request.url));
  }

  const audience: AuthAudience =
    request.nextUrl.searchParams.get("audience") === "users" ? "users" : "admin";
  const next = safeNext(request.nextUrl.searchParams.get("next"), audience);

  const state = randomToken();
  const nonce = randomToken();
  const verifier = randomToken(43);
  const url = authorizeUrl({
    origin,
    state,
    nonce,
    challenge: pkceChallenge(verifier),
  });

  const response = NextResponse.redirect(url);
  const options = cookieOptions(OAUTH_COOKIE_MAX_AGE);
  response.cookies.set(OAUTH_STATE_COOKIE, state, options);
  response.cookies.set(OAUTH_NONCE_COOKIE, nonce, options);
  response.cookies.set(OAUTH_VERIFIER_COOKIE, verifier, options);
  response.cookies.set(OAUTH_AUDIENCE_COOKIE, audience, options);
  if (next) response.cookies.set(OAUTH_NEXT_COOKIE, next, options);
  else response.cookies.delete({ name: OAUTH_NEXT_COOKIE, path: OAUTH_COOKIE_PATH });
  return response;
}
