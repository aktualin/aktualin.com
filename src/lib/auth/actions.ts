"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { destroySession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { hashIp } from "@/lib/newsletter/token";
import { createNotifyToken } from "@/lib/reader-notifications/token";
import { publicSiteUrl } from "@/lib/newsletter/token";
import { homePathFor, isStaffRole, signInPathFor } from "./roles";

// Email + password auth against Supabase Auth. Supabase owns the credential and
// the session; this module adds the app-level policy on top: the account must
// exist in the `User` metadata table, be active, and the editorial door
// additionally requires a staff role.

export type SignInState = { error: string | null };
export type SignUpState = { status: "idle" | "error" | "confirm"; message: string | null };
export type PasswordResetState = { status: "idle" | "error" | "success"; message: string | null };

const schema = z.object({
  email: z.string().trim().email("Email tidak valid."),
  password: z.string().min(1, "Kata sandi wajib diisi."),
  audience: z.enum(["admin", "users"]),
  next: z.string().optional(),
});

function safeNext(value: string | undefined, audience: "admin" | "users") {
  if (!value) return null;
  if (!value.startsWith("/") || value.startsWith("//")) return null;
  if (value.startsWith("/admin/login") || value.startsWith("/users/signin") || value.startsWith("/users/daftar")) return null;
  if (audience === "admin" && !value.startsWith("/admin")) return null;
  if (audience === "users" && value.startsWith("/admin")) return null;
  return value;
}

// createNotifyToken lives in @/lib/reader-notifications/token so it can be
// imported by non-action modules (digest sender) without "use server" rules.

// Small in-memory limiter per process (same pattern as newsletter signup).
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;
const RATE_LIMIT_MAX = 10;
type RateBucket = { count: number; resetAt: number };
const globalForLimit = globalThis as unknown as { signUpRateLimit?: Map<string, RateBucket> };
const rateBuckets = (globalForLimit.signUpRateLimit ??= new Map());
function isRateLimited(key: string): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    if (rateBuckets.size > 500) {
      for (const [k, entry] of rateBuckets) if (entry.resetAt <= now) rateBuckets.delete(k);
    }
    return false;
  }
  bucket.count += 1;
  return bucket.count > RATE_LIMIT_MAX;
}

async function clientIp(): Promise<string> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for") ?? "";
  return forwarded.split(",")[0]?.trim() || h.get("x-real-ip")?.trim() || "unknown";
}

// The OAuth/recovery callback must land on the origin the user is actually on,
// otherwise local/preview logins would bounce to production. Prefer the
// request's forwarded host and fall back to the configured site URL.
async function authOrigin(): Promise<string> {
  const h = await headers();
  const host =
    h.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    h.get("host")?.trim();
  if (!host) return publicSiteUrl();
  const proto =
    h.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
    (process.env.NODE_ENV === "production" ? "https" : "http");
  return `${proto}://${host}`;
}

export async function signInAction(
  _previous: SignInState,
  formData: FormData,
): Promise<SignInState> {
  const parsed = schema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    audience: formData.get("audience") === "users" ? "users" : "admin",
    next: formData.get("next") || undefined,
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data tidak valid." };
  }

  const { email, password, audience } = parsed.data;
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.toLowerCase(),
    password,
  });

  if (error || !data.user) {
    // GoTrue returns 400 invalid_credentials for both a wrong password and an
    // unknown email; do not leak which one it was.
    if (error?.code === "email_not_confirmed") {
      return { error: "Email ini belum dikonfirmasi. Cek inbox Anda atau hubungi administrator." };
    }
    return { error: "Email atau kata sandi salah." };
  }

  const profile = await prisma.user.findUnique({
    where: { id: data.user.id },
    select: { role: true, isActive: true },
  });

  if (!profile || !profile.isActive) {
    await supabase.auth.signOut();
    return {
      error: profile
        ? "Akun ini sedang dinonaktifkan."
        : "Email ini belum terdaftar. Buat akun baru atau hubungi administrator.",
    };
  }

  if (audience === "admin" && !isStaffRole(profile.role)) {
    await supabase.auth.signOut();
    return { error: "Akun ini tidak punya akses ke panel redaksi." };
  }

  await prisma.user.update({
    where: { id: data.user.id },
    data: { lastLoginAt: new Date() },
  });

  redirect(safeNext(parsed.data.next, audience) ?? homePathFor(profile.role));
}

const signUpSchema = z
  .object({
    name: z.string().trim().min(2, "Nama minimal 2 karakter.").max(120, "Nama terlalu panjang."),
    email: z.string().trim().email("Email tidak valid.").max(254),
    password: z.string().min(8, "Kata sandi minimal 8 karakter.").max(200),
    confirm: z.string().min(1, "Konfirmasi kata sandi wajib diisi."),
    next: z.string().optional(),
  })
  .refine((d) => d.password === d.confirm, {
    message: "Konfirmasi kata sandi tidak cocok.",
    path: ["confirm"],
  });

export async function signUpAction(
  _previous: SignUpState,
  formData: FormData,
): Promise<SignUpState> {
  // Honeypot: a real reader never fills this off-screen field.
  const honeypot = String(formData.get("website") ?? "").trim();
  if (honeypot) {
    return { status: "confirm", message: "Akun berhasil dibuat. Silakan cek email Anda untuk konfirmasi." };
  }

  const parsed = signUpSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
    confirm: formData.get("confirm"),
    next: formData.get("next") || undefined,
  });
  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Data tidak valid." };
  }

  const ip = await clientIp();
  if (isRateLimited(hashIp(ip))) {
    return { status: "error", message: "Terlalu banyak percobaan. Coba lagi nanti." };
  }

  const email = parsed.data.email.toLowerCase();
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase.auth.signUp({
    email,
    password: parsed.data.password,
    options: { data: { name: parsed.data.name } },
  });

  if (error) {
    // Do not leak whether the email is registered.
    if (/already|registered|exists/i.test(error.message)) {
      return { status: "error", message: "Tidak dapat membuat akun dengan email ini. Coba masuk atau gunakan email lain." };
    }
    return { status: "error", message: "Pendaftaran gagal. Coba lagi." };
  }

  const user = data.user;
  // Supabase may return a user with empty identities when the email is already
  // registered but email confirmation is enabled (anti-enumeration behavior).
  if (!user || (Array.isArray(user.identities) && user.identities.length === 0)) {
    return { status: "error", message: "Tidak dapat membuat akun dengan email ini. Coba masuk atau gunakan email lain." };
  }

  try {
    await prisma.user.upsert({
      where: { id: user.id },
      create: {
        id: user.id,
        email,
        name: parsed.data.name,
        role: "CUSTOMER",
        isActive: true,
        notifyNewArticles: true,
        notifyToken: createNotifyToken(),
      },
      update: {
        // If a profile row already existed (e.g. admin-created stub), keep role
        // unless it is already CUSTOMER; never escalate privileges.
        name: parsed.data.name,
        email,
      },
    });
  } catch (e) {
    // Auth user exists but profile creation failed; roll back auth user so the
    // person can retry cleanly.
    await createSupabaseAdminClient()
      .auth.admin.deleteUser(user.id)
      .catch(() => null);
    console.error("signUpAction: gagal membuat profil pembaca", e);
    return { status: "error", message: "Pendaftaran gagal. Coba lagi." };
  }

  // If Supabase returned a session (email confirmation disabled), the user is
  // already signed in via the SSR client cookies.
  if (data.session) {
    redirect(safeNext(parsed.data.next, "users") ?? "/users");
  }

  return {
    status: "confirm",
    message: "Akun berhasil dibuat. Silakan cek email Anda untuk konfirmasi, lalu masuk.",
  };
}

// Used by the public-site account menu. Readers and staff both land back on the
// homepage after signing out; the session cookies are the only state to clear.
export async function signOutAction() {
  await destroySession();
  redirect("/");
}

// ─────────────────────────────── SSO / OAuth ────────────────────────────────

export async function oauthSignInAction(formData: FormData) {
  const provider = formData.get("provider") === "apple" ? "apple" : "google";
  const audience = formData.get("audience") === "admin" ? "admin" : "users";
  const next = safeNext(String(formData.get("next") ?? "") || undefined, audience);

  const params = new URLSearchParams({ audience });
  if (next) params.set("next", next);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo: `${await authOrigin()}/auth/callback?${params.toString()}` },
  });

  if (error || !data.url) {
    redirect(`${signInPathFor(audience)}?error=oauth`);
  }

  redirect(data.url);
}

// ───────────────────────────── Forget / reset password ──────────────────────

const resetRequestSchema = z.object({
  email: z.string().trim().email("Email tidak valid.").max(254),
  audience: z.enum(["admin", "users"]).default("users"),
});

export async function requestPasswordResetAction(
  _previous: PasswordResetState,
  formData: FormData,
): Promise<PasswordResetState> {
  const parsed = resetRequestSchema.safeParse({
    email: formData.get("email"),
    audience: formData.get("audience") === "admin" ? "admin" : "users",
  });
  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Data tidak valid." };
  }

  const ip = await clientIp();
  if (isRateLimited(`reset:${hashIp(ip)}`)) {
    return { status: "error", message: "Terlalu banyak percobaan. Coba lagi nanti." };
  }

  const { email, audience } = parsed.data;
  const resetPath = `/reset-sandi?audience=${audience}`;
  const redirectTo = `${await authOrigin()}/auth/callback?audience=${audience}&next=${encodeURIComponent(resetPath)}`;

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email.toLowerCase(), { redirectTo });
  if (error) {
    console.error("requestPasswordResetAction:", error.message);
  }

  // Always report success so the form cannot be used to enumerate accounts.
  return {
    status: "success",
    message: "Jika email itu terdaftar, kami sudah mengirim tautan untuk mengatur ulang kata sandi. Cek inbox dan folder spam Anda.",
  };
}

const resetPasswordSchema = z
  .object({
    password: z.string().min(8, "Kata sandi minimal 8 karakter.").max(200),
    confirm: z.string().min(1, "Konfirmasi kata sandi wajib diisi."),
    audience: z.enum(["admin", "users"]).default("users"),
  })
  .refine((d) => d.password === d.confirm, {
    message: "Konfirmasi kata sandi tidak cocok.",
    path: ["confirm"],
  });

export async function resetPasswordAction(
  _previous: PasswordResetState,
  formData: FormData,
): Promise<PasswordResetState> {
  const parsed = resetPasswordSchema.safeParse({
    password: formData.get("password"),
    confirm: formData.get("confirm"),
    audience: formData.get("audience") === "admin" ? "admin" : "users",
  });
  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Data tidak valid." };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return {
      status: "error",
      message: "Sesi pengaturan ulang tidak valid atau sudah kedaluwarsa. Minta tautan baru.",
    };
  }

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    return { status: "error", message: "Gagal mengubah kata sandi. Minta tautan baru dan coba lagi." };
  }

  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } }).catch(() => null);

  redirect(parsed.data.audience === "admin" ? "/admin" : "/users");
}
