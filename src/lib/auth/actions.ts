"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { homePathFor, isStaffRole } from "./roles";

// Email + password sign-in against Supabase Auth. Supabase owns the credential
// and the session; this action only adds the app-level policy on top: the
// account must exist in the `User` metadata table, be active, and the editorial
// door additionally requires a staff role.

export type SignInState = { error: string | null };

const schema = z.object({
  email: z.string().trim().email("Email tidak valid."),
  password: z.string().min(1, "Kata sandi wajib diisi."),
  audience: z.enum(["admin", "users"]),
  next: z.string().optional(),
});

function safeNext(value: string | undefined, audience: "admin" | "users") {
  if (!value) return null;
  if (!value.startsWith("/") || value.startsWith("//")) return null;
  if (value.startsWith("/admin/login") || value.startsWith("/users/signin")) return null;
  if (audience === "admin" && !value.startsWith("/admin")) return null;
  if (audience === "users" && value.startsWith("/admin")) return null;
  return value;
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
      return { error: "Email ini belum dikonfirmasi. Hubungi administrator." };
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
        : "Email ini belum terdaftar. Minta administrator menambahkan akun Anda.",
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
