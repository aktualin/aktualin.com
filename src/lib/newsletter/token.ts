import { createHash, randomBytes } from "node:crypto";
import { siteUrl } from "@/lib/seo";

// Newsletter tokens are opaque capability URLs: whoever holds the token can
// unsubscribe that address, so they must be unguessable and unique per row.
export function createUnsubscribeToken(): string {
  return randomBytes(32).toString("hex");
}

export function publicSiteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim() || siteUrl();
  return configured.replace(/\/+$/, "");
}

export function unsubscribeUrl(token: string): string {
  return `${publicSiteUrl()}/newsletter/berhenti?token=${encodeURIComponent(token)}`;
}

/**
 * Salted SHA-256 of the request IP. Only the hash is persisted on the
 * subscriber row, so the newsletter list can never be turned into a visitor
 * log. The salt falls back to a server-only secret that already exists.
 */
export function hashIp(ip: string): string {
  const salt =
    process.env.NEWSLETTER_IP_SALT?.trim() ||
    process.env.JWT_SECRET?.trim() ||
    "aktualin-newsletter";
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex");
}
