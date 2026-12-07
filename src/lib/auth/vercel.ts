import { createHash, randomBytes } from "node:crypto";

// Sign in with Vercel — OAuth 2.0 / OpenID Connect, PKCE S256.
//
// Identity is the `sub` claim from the userinfo endpoint. We never store Vercel
// access/refresh tokens: they are exchanged once, used to read the profile, and
// then dropped. The durable session is still our own JWT + rotating refresh
// token (src/lib/auth/session.ts), so revocation stays under our control.

const AUTHORIZE_URL = "https://vercel.com/oauth/authorize";
const TOKEN_URL = "https://api.vercel.com/login/oauth/token";
const USERINFO_URL = "https://api.vercel.com/login/oauth/userinfo";

export const OAUTH_COOKIE_PREFIX = "vercel_oauth";
export const OAUTH_STATE_COOKIE = `${OAUTH_COOKIE_PREFIX}_state`;
export const OAUTH_NONCE_COOKIE = `${OAUTH_COOKIE_PREFIX}_nonce`;
export const OAUTH_VERIFIER_COOKIE = `${OAUTH_COOKIE_PREFIX}_verifier`;
export const OAUTH_AUDIENCE_COOKIE = `${OAUTH_COOKIE_PREFIX}_audience`;
export const OAUTH_NEXT_COOKIE = `${OAUTH_COOKIE_PREFIX}_next`;
export const OAUTH_COOKIE_PATH = "/api/auth";
export const OAUTH_COOKIE_MAX_AGE = 10 * 60;

export type AuthAudience = "admin" | "users";

export interface VercelProfile {
  sub: string;
  email: string;
  name: string;
  picture: string | null;
  preferredUsername: string | null;
}

function clientId() {
  const value = process.env.NEXT_PUBLIC_VERCEL_APP_CLIENT_ID;
  if (!value) throw new Error("NEXT_PUBLIC_VERCEL_APP_CLIENT_ID is not set");
  return value;
}

function clientSecret() {
  const value = process.env.VERCEL_APP_CLIENT_SECRET;
  if (!value) throw new Error("VERCEL_APP_CLIENT_SECRET is not set");
  return value;
}

// The callback URL must match one registered on the Vercel App. Preview
// deployments get their own hostname, so the project-level callback option in
// the Vercel dashboard covers `*.vercel.app`; this allowlist only decides which
// incoming origins we are willing to build that URL from.
export function resolveOrigin(origin: string): string | null {
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return null;
  }

  const configured = (process.env.AUTH_ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  const allowed =
    url.hostname === "localhost" ||
    url.hostname === "127.0.0.1" ||
    url.hostname.endsWith(".vercel.app") ||
    url.origin === process.env.NEXT_PUBLIC_APP_URL ||
    configured.includes(url.origin);

  return allowed ? url.origin : null;
}

export function callbackUrl(origin: string) {
  return `${origin}/api/auth/callback`;
}

export function randomToken(bytes = 32) {
  return randomBytes(bytes).toString("base64url");
}

export function pkceChallenge(verifier: string) {
  return createHash("sha256").update(verifier).digest("base64url");
}

export function authorizeUrl({
  origin,
  state,
  nonce,
  challenge,
}: {
  origin: string;
  state: string;
  nonce: string;
  challenge: string;
}) {
  const params = new URLSearchParams({
    client_id: clientId(),
    redirect_uri: callbackUrl(origin),
    response_type: "code",
    scope: "openid email profile",
    state,
    nonce,
    code_challenge: challenge,
    code_challenge_method: "S256",
  });
  return `${AUTHORIZE_URL}?${params.toString()}`;
}

interface TokenResponse {
  access_token: string;
  id_token?: string;
  token_type?: string;
  expires_in?: number;
  scope?: string;
}

export async function exchangeCode({
  code,
  verifier,
  origin,
}: {
  code: string;
  verifier: string;
  origin: string;
}): Promise<TokenResponse> {
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: clientId(),
      client_secret: clientSecret(),
      code,
      code_verifier: verifier,
      redirect_uri: callbackUrl(origin),
    }),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Token exchange failed: ${response.status} ${await response.text()}`);
  }
  return (await response.json()) as TokenResponse;
}

// The ID token arrives over TLS directly from the token endpoint. We only need
// its nonce here; identity itself comes from the authenticated userinfo call.
export function idTokenNonce(idToken: string | undefined): string | null {
  if (!idToken) return null;
  const payload = idToken.split(".")[1];
  if (!payload) return null;
  try {
    const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      nonce?: unknown;
    };
    return typeof decoded.nonce === "string" ? decoded.nonce : null;
  } catch {
    return null;
  }
}

export async function fetchProfile(accessToken: string): Promise<VercelProfile> {
  const response = await fetch(USERINFO_URL, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Userinfo failed: ${response.status}`);
  }

  const data = (await response.json()) as {
    sub?: unknown;
    email?: unknown;
    name?: unknown;
    picture?: unknown;
    preferred_username?: unknown;
  };

  if (typeof data.sub !== "string" || typeof data.email !== "string") {
    throw new Error("Userinfo response is missing sub/email");
  }

  return {
    sub: data.sub,
    email: data.email.toLowerCase(),
    name: typeof data.name === "string" && data.name.trim() ? data.name : data.email,
    picture: typeof data.picture === "string" ? data.picture : null,
    preferredUsername:
      typeof data.preferred_username === "string" ? data.preferred_username : null,
  };
}
