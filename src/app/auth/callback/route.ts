import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { prisma } from "@/lib/prisma";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createNotifyToken } from "@/lib/reader-notifications/token";
import { homePathFor, isStaffRole, signInPathFor } from "@/lib/auth/roles";

// Shared auth callback for OAuth (Google/Apple) and email links. Supabase may
// redirect with either `?code=` (PKCE) or `?token_hash=&type=` (custom email
// template), so both are accepted here.

function first(value: string | null): string {
  return (value ?? "").trim();
}

function safeNext(value: string, audience: "admin" | "users") {
  if (!value.startsWith("/") || value.startsWith("//")) return null;
  if (value.startsWith("/admin/login") || value.startsWith("/users/signin") || value.startsWith("/users/daftar")) return null;
  // Recovery links land on the shared reset page for both audiences.
  if (value.startsWith("/reset-sandi")) return value;
  if (audience === "admin" && !value.startsWith("/admin")) return null;
  if (audience === "users" && value.startsWith("/admin")) return null;
  return value;
}

function failure(request: Request, audience: "admin" | "users", code: string) {
  const target = new URL(signInPathFor(audience), request.url);
  target.searchParams.set("error", code);
  return NextResponse.redirect(target);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const audience = first(url.searchParams.get("audience")) === "admin" ? "admin" : "users";
  const nextParam = first(url.searchParams.get("next"));
  const code = first(url.searchParams.get("code"));
  const tokenHash = first(url.searchParams.get("token_hash"));
  const type = first(url.searchParams.get("type"));
  const providerError = first(url.searchParams.get("error_description")) || first(url.searchParams.get("error"));

  if (providerError) return failure(request, audience, "oauth");

  const supabase = await createSupabaseServerClient();

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) return failure(request, audience, "auth");
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      type: type as EmailOtpType,
      token_hash: tokenHash,
    });
    if (error) return failure(request, audience, "auth");
  } else {
    return failure(request, audience, "auth");
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return failure(request, audience, "auth");

  const isRecovery = type === "recovery" || nextParam.startsWith("/reset-sandi");
  let profile = await prisma.user.findUnique({
    where: { id: user.id },
    select: { role: true, isActive: true },
  });

  // A first-time SSO reader gets a CUSTOMER profile automatically. Recovery and
  // editorial logins require an existing account.
  if (!profile && audience === "users" && !isRecovery) {
    const metadata = (user.user_metadata ?? {}) as Record<string, unknown>;
    const name =
      (typeof metadata.full_name === "string" && metadata.full_name.trim()) ||
      (typeof metadata.name === "string" && metadata.name.trim()) ||
      user.email?.split("@")[0] ||
      "Pembaca";
    try {
      profile = await prisma.user.create({
        data: {
          id: user.id,
          email: user.email ?? `${user.id}@unknown.local`,
          name,
          role: "CUSTOMER",
          isActive: true,
          notifyNewArticles: true,
          notifyToken: createNotifyToken(),
        },
        select: { role: true, isActive: true },
      });
    } catch (error) {
      console.error("callback: gagal membuat profil SSO", error);
      await supabase.auth.signOut().catch(() => null);
      return failure(request, audience, "noaccount");
    }
  }

  if (!profile || !profile.isActive) {
    await supabase.auth.signOut().catch(() => null);
    return failure(request, audience, profile ? "inactive" : "noaccount");
  }

  if (audience === "admin" && !isStaffRole(profile.role)) {
    await supabase.auth.signOut().catch(() => null);
    return failure(request, audience, "notstaff");
  }

  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } }).catch(() => null);

  const target = safeNext(nextParam, audience) ?? homePathFor(profile.role);
  return NextResponse.redirect(new URL(target, request.url));
}
