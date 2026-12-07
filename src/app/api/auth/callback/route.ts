import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import {
  REFRESH_COOKIE,
  SESSION_COOKIE,
} from "@/lib/auth/token";
import {
  accessCookieOptions,
  issueSession,
  refreshCookieOptions,
} from "@/lib/auth/session";
import { provisionVercelUser } from "@/lib/auth/provision";
import { homePathFor, isStaffRole, signInPathFor } from "@/lib/auth/roles";
import {
  OAUTH_AUDIENCE_COOKIE,
  OAUTH_COOKIE_PATH,
  OAUTH_NEXT_COOKIE,
  OAUTH_NONCE_COOKIE,
  OAUTH_STATE_COOKIE,
  OAUTH_VERIFIER_COOKIE,
  exchangeCode,
  fetchProfile,
  idTokenNonce,
  resolveOrigin,
  type AuthAudience,
} from "@/lib/auth/vercel";

const TEMP_COOKIES = [
  OAUTH_STATE_COOKIE,
  OAUTH_NONCE_COOKIE,
  OAUTH_VERIFIER_COOKIE,
  OAUTH_AUDIENCE_COOKIE,
  OAUTH_NEXT_COOKIE,
];

function clearTempCookies(response: NextResponse) {
  for (const name of TEMP_COOKIES) {
    response.cookies.delete({ name, path: OAUTH_COOKIE_PATH });
  }
  return response;
}

function fail(origin: string, audience: AuthAudience, reason: string) {
  const url = new URL(signInPathFor(audience), origin);
  url.searchParams.set("error", reason);
  return clearTempCookies(NextResponse.redirect(url));
}

function equal(a: string | undefined, b: string | undefined) {
  return Boolean(a && b && a.length === b.length && a === b);
}

export async function GET(request: NextRequest) {
  const origin = resolveOrigin(request.nextUrl.origin);
  if (!origin) {
    return NextResponse.redirect(new URL("/admin/login?error=origin", request.url));
  }

  const store = await cookies();
  const audience: AuthAudience =
    store.get(OAUTH_AUDIENCE_COOKIE)?.value === "users" ? "users" : "admin";

  if (request.nextUrl.searchParams.get("error")) {
    return fail(origin, audience, "denied");
  }

  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const expectedState = store.get(OAUTH_STATE_COOKIE)?.value;
  const expectedNonce = store.get(OAUTH_NONCE_COOKIE)?.value;
  const verifier = store.get(OAUTH_VERIFIER_COOKIE)?.value;
  const next = store.get(OAUTH_NEXT_COOKIE)?.value ?? null;

  if (!code || !equal(state ?? undefined, expectedState) || !verifier) {
    return fail(origin, audience, "state");
  }

  try {
    const tokens = await exchangeCode({ code, verifier, origin });

    if (expectedNonce && idTokenNonce(tokens.id_token) !== expectedNonce) {
      return fail(origin, audience, "nonce");
    }

    const profile = await fetchProfile(tokens.access_token);
    const provisioned = await provisionVercelUser(profile);

    if (!provisioned.ok) {
      return fail(origin, audience, provisioned.reason);
    }

    const user = provisioned.user;

    // A reader can never enter the editorial panel; staff may use either door.
    if (audience === "admin" && !isStaffRole(user.role)) {
      return fail(origin, audience, "forbidden");
    }

    const session = await issueSession(
      { sub: user.id, role: user.role, v: user.sessionVersion },
      request.headers.get("user-agent"),
    );

    const destination = next ?? homePathFor(user.role);
    const response = NextResponse.redirect(new URL(destination, origin));
    // A redirect from a route handler does not merge cookies written through
    // cookies(), so both session halves are set on this response directly.
    response.cookies.set(SESSION_COOKIE, session.accessToken, accessCookieOptions());
    response.cookies.set(
      REFRESH_COOKIE,
      session.refreshCookieValue,
      refreshCookieOptions(),
    );
    return clearTempCookies(response);
  } catch (error) {
    console.error("Sign in with Vercel callback failed:", error);
    return fail(origin, audience, "oauth");
  }
}
