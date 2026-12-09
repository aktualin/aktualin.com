import nodemailer, { type Transporter } from "nodemailer";

// One SMTP configuration for the whole newsroom. Nodemailer lives on the server
// only: an import from a Client Component would leak the credentials into the
// browser bundle, so nothing in this module is re-exported to the client.
//
// The configured host for Zoho Mail is `mail.zoho.com`, but its SMTP listener
// is `smtp.zoho.com`. Some networks only route one of the two, so the sender
// remembers which host worked and reuses it for the rest of the process.

const CONNECTION_ERRORS = new Set([
  "ESOCKET",
  "ETIMEDOUT",
  "ECONNECTION",
  "ECONNREFUSED",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "ENOTFOUND",
  "EDNS",
]);

function configuredHost(): string {
  return process.env.SMTP_HOST?.trim() || "smtp.zoho.com";
}

function fallbackHost(primary: string): string | null {
  const explicit = process.env.SMTP_HOST_FALLBACK?.trim();
  if (explicit && explicit !== primary) return explicit;
  // Zoho's documented SMTP endpoint. Only used when the primary host cannot be
  // reached at the socket level; authentication errors never trigger a retry.
  if (primary === "mail.zoho.com") return "smtp.zoho.com";
  return null;
}

function smtpPort(): number {
  const parsed = Number(process.env.SMTP_PORT ?? 465);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 465;
}

function fromAddress(): string {
  const configured = process.env.SMTP_FROM?.trim() || process.env.SMTP_USER?.trim();
  const email = configured || "info@aktualin.com";
  // Keep the display name stable so inboxes show "Aktualin" instead of the
  // bare mailbox, even when SMTP_FROM is only an address.
  return /<[^>]+>/.test(email) ? email : `"Aktualin" <${email}>`;
}

export function replyToAddress(): string {
  return process.env.SMTP_REPLY_TO?.trim() || process.env.SMTP_USER?.trim() || "info@aktualin.com";
}

const transports = new Map<string, Transporter>();
let workingHost: string | null = null;

function transportFor(host: string): Transporter {
  const cached = transports.get(host);
  if (cached) return cached;

  const transporter = nodemailer.createTransport({
    host,
    port: smtpPort(),
    secure: true,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASSWORD,
    },
    pool: true,
    maxConnections: 3,
    maxMessages: 100,
    connectionTimeout: 20_000,
    greetingTimeout: 20_000,
    socketTimeout: 45_000,
  });
  transports.set(host, transporter);
  return transporter;
}

export interface SendMailInput {
  to: string;
  subject: string;
  html: string;
  text: string;
}

function isConnectionError(error: unknown): boolean {
  const code = (error as { code?: string } | null)?.code;
  return typeof code === "string" && CONNECTION_ERRORS.has(code);
}

async function deliver(host: string, input: SendMailInput) {
  const info = await transportFor(host).sendMail({
    from: fromAddress(),
    replyTo: replyToAddress(),
    to: input.to,
    subject: input.subject,
    html: input.html,
    text: input.text,
  });
  return info;
}

/**
 * Send one transactional or campaign email.
 *
 * The first failure that looks like a network problem (not an auth failure)
 * retries once through the fallback SMTP host, then remembers the host that
 * worked. The error is re-thrown with its code so callers can record it —
 * the password is never included in logs or error messages.
 */
export async function sendMail(input: SendMailInput) {
  const primary = workingHost ?? configuredHost();
  const fallback = workingHost ? null : fallbackHost(primary);

  try {
    const info = await deliver(primary, input);
    workingHost = primary;
    return info;
  } catch (error) {
    if (!fallback || !isConnectionError(error)) throw error;

    const info = await deliver(fallback, input);
    workingHost = fallback;
    return info;
  }
}

/** Close pooled connections; used by scripts and tests that must exit cleanly. */
export function closeMailTransport() {
  for (const transporter of transports.values()) transporter.close();
  transports.clear();
  workingHost = null;
}

export function mailFailureMessage(error: unknown): string {
  const code = (error as { code?: string } | null)?.code;
  const message = (error as { message?: string } | null)?.message;
  if (code && message) return `${code}: ${message}`;
  return message || "Pengiriman email gagal.";
}
