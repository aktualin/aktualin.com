import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";
import {
  REFRESH_MAX_AGE_SECONDS,
  signAccessToken,
  type AccessClaims,
} from "./token";

// The durable half of a session. The refresh cookie is an opaque "<id>.<secret>"
// string, never a JWT: the row id (also the JWT jti equivalent) locates the
// record and only a SHA-256 of the secret is stored, so a database dump cannot
// be replayed. Every use rotates the token — the old row is revoked and points
// at its replacement — which turns a stolen, already-used token into a tripwire.
//
// No "server-only" guard: proxy.ts (middleware) imports this to refresh an
// expired access token before the admin page renders.

function sha256(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function safeEqualHex(a: string, b: string) {
  if (a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
}

export interface IssuedRefresh {
  cookieValue: string;
  expiresAt: Date;
}

// Mints a fresh refresh-token row and returns the cookie value to hand the
// browser. Secrets are never persisted in the clear.
export async function issueRefreshToken(
  userId: string,
  userAgent?: string | null,
): Promise<IssuedRefresh> {
  const secret = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + REFRESH_MAX_AGE_SECONDS * 1000);
  const row = await prisma.refreshToken.create({
    data: {
      userId,
      tokenHash: sha256(secret),
      expiresAt,
      userAgent: userAgent?.slice(0, 300) ?? null,
    },
    select: { id: true },
  });
  return { cookieValue: `${row.id}.${secret}`, expiresAt };
}

function parse(cookieValue: string): { id: string; secret: string } | null {
  const dot = cookieValue.indexOf(".");
  if (dot <= 0) return null;
  return { id: cookieValue.slice(0, dot), secret: cookieValue.slice(dot + 1) };
}

export interface RotationResult {
  claims: AccessClaims;
  accessToken: string;
  refresh: IssuedRefresh;
}

// Validates the presented refresh token and rotates it. Returns null for any
// invalid, expired, deactivated or reused token; the caller then clears the
// cookies and sends the browser to the login form.
export async function rotateRefreshToken(
  cookieValue: string,
  userAgent?: string | null,
): Promise<RotationResult | null> {
  const parsed = parse(cookieValue);
  if (!parsed) return null;

  const row = await prisma.refreshToken.findUnique({
    where: { id: parsed.id },
    select: {
      id: true,
      tokenHash: true,
      expiresAt: true,
      revokedAt: true,
      userId: true,
      user: { select: { role: true, isActive: true, sessionVersion: true } },
    },
  });

  if (!row || !safeEqualHex(row.tokenHash, sha256(parsed.secret))) return null;

  // A token that was already rotated is being presented again: either a stale
  // tab or a stolen copy. Treat it as theft and revoke the user's whole chain.
  if (row.revokedAt) {
    await prisma.refreshToken.updateMany({
      where: { userId: row.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return null;
  }

  if (row.expiresAt.getTime() < Date.now() || !row.user.isActive) return null;

  const next = await issueRefreshToken(row.userId, userAgent);
  const nextId = parse(next.cookieValue)!.id;
  await prisma.refreshToken.update({
    where: { id: row.id },
    data: { revokedAt: new Date(), replacedById: nextId },
  });

  const claims: AccessClaims = {
    sub: row.userId,
    role: row.user.role,
    v: row.user.sessionVersion,
  };
  return { claims, accessToken: await signAccessToken(claims), refresh: next };
}

// Logout: burn just the presented token.
export async function revokeRefreshToken(cookieValue: string | undefined) {
  if (!cookieValue) return;
  const parsed = parse(cookieValue);
  if (!parsed) return;
  await prisma.refreshToken
    .updateMany({ where: { id: parsed.id, revokedAt: null }, data: { revokedAt: new Date() } })
    .catch(() => null);
}

// Password change / deactivate: burn every outstanding token for the user.
export async function revokeAllForUser(userId: string) {
  await prisma.refreshToken.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}
