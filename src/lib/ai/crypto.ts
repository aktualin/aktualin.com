import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  scryptSync,
} from "node:crypto";

// API keys live encrypted in Postgres. The AES key is derived from JWT_SECRET
// with a fixed, application-specific salt so a database dump alone cannot be
// turned back into working credentials.
//
// Stored format: "<iv>:<authTag>:<ciphertext>", each part base64.

const ALGORITHM = "aes-256-gcm";
const KEY_BYTES = 32;
const IV_BYTES = 12;
const APP_SALT = "aktualin.ai-provider-key.v1";

let cachedSecret: string | null = null;
let cachedKey: Buffer | null = null;

function encryptionKey(): Buffer {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET belum diatur; kunci AI tidak bisa disiapkan.");
  }

  // Deriving is deliberately slow; keep the result for the process lifetime.
  if (!cachedKey || cachedSecret !== secret) {
    cachedKey = scryptSync(secret, APP_SALT, KEY_BYTES);
    cachedSecret = secret;
  }

  return cachedKey;
}

/** Encrypt a secret (an API key). Never log the input or the output. */
export function encryptSecret(plaintext: string): string {
  if (!plaintext) throw new Error("Rahasia kosong tidak bisa dienkripsi.");

  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, encryptionKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return [
    iv.toString("base64"),
    tag.toString("base64"),
    encrypted.toString("base64"),
  ].join(":");
}

/** Decrypt a value produced by {@link encryptSecret}. */
export function decryptSecret(payload: string): string {
  const parts = payload.split(":");
  if (parts.length !== 3) {
    throw new Error("Data kunci AI tidak valid.");
  }

  const [ivPart, tagPart, cipherPart] = parts;
  const iv = Buffer.from(ivPart, "base64");
  const tag = Buffer.from(tagPart, "base64");
  const data = Buffer.from(cipherPart, "base64");

  const decipher = createDecipheriv(ALGORITHM, encryptionKey(), iv);
  decipher.setAuthTag(tag);

  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

/** Display-safe tail of a secret (e.g. "a1b2"). */
export function secretHint(secret: string): string {
  const trimmed = secret.trim();
  if (trimmed.length < 4) return "****";
  return trimmed.slice(-4);
}
