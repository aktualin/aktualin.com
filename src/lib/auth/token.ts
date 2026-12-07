import { SignJWT, jwtVerify } from "jose";
import type { UserRole } from "@/generated/prisma/enums";

// Pure access-token plumbing: jose only, no database and no next/headers, so the
// same module runs in proxy.ts (middleware) and in the data-access layer.
//
// The access token is a short-lived, stateless JWT. It carries the user's
// sessionVersion, so a password change or forced logout bumps the column and
// every outstanding access token stops matching on the next request. The
// durable, revocable half of the session is the opaque refresh token in
// refresh.ts.

export const SESSION_COOKIE = "aktualin_session";
export const REFRESH_COOKIE = "aktualin_refresh";

// Access tokens are cheap to re-mint from a refresh token, so keep them short:
// a stolen access token is useless within the quarter hour.
export const ACCESS_MAX_AGE_SECONDS = 60 * 15;
export const REFRESH_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

export interface AccessClaims {
  sub: string;
  role: UserRole;
  v: number;
}

function secret() {
  const value = process.env.JWT_SECRET;
  if (!value) throw new Error("JWT_SECRET is not set");
  return new TextEncoder().encode(value);
}

export async function signAccessToken(claims: AccessClaims) {
  return new SignJWT({ role: claims.role, v: claims.v, typ: "access" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(claims.sub)
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_MAX_AGE_SECONDS}s`)
    .sign(secret());
}

export async function verifyAccessToken(token: string): Promise<AccessClaims | null> {
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    if (
      payload.typ !== "access" ||
      !payload.sub ||
      typeof payload.role !== "string" ||
      typeof payload.v !== "number"
    ) {
      return null;
    }
    return { sub: payload.sub, role: payload.role as UserRole, v: payload.v };
  } catch {
    // Expired, tampered with, or signed with another secret.
    return null;
  }
}
