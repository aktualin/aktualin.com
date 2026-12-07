import { SignJWT, jwtVerify } from "jose";
import type { UserRole } from "@/generated/prisma/enums";

// Pure JWT plumbing shared by the session helpers and proxy.ts. Nothing here
// touches next/headers or the database, so the same module is safe in either
// runtime.
//
// The token carries the user's session version. A password change or a forced
// logout bumps User.sessionVersion, and every previously issued token stops
// matching on the next request — no session table, no revocation list.

export const SESSION_COOKIE = "aktualin_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

export interface SessionClaims {
  sub: string;
  role: UserRole;
  v: number;
}

function secret() {
  const value = process.env.JWT_SECRET;
  if (!value) throw new Error("JWT_SECRET is not set");
  return new TextEncoder().encode(value);
}

export async function signSession(claims: SessionClaims) {
  return new SignJWT({ role: claims.role, v: claims.v })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(claims.sub)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(secret());
}

export async function verifySession(token: string): Promise<SessionClaims | null> {
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    if (!payload.sub || typeof payload.role !== "string" || typeof payload.v !== "number") {
      return null;
    }
    return { sub: payload.sub, role: payload.role as UserRole, v: payload.v };
  } catch {
    // Expired, tampered with, or signed with another secret.
    return null;
  }
}
