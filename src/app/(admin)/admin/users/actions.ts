"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, requireRole } from "@/lib/auth/dal";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { refreshArticles } from "@/lib/revalidate";

const schema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2, "Nama minimal 2 karakter."),
  email: z.string().trim().email("Email tidak valid."),
  title: z.string().trim().optional(),
  bio: z.string().trim().optional(),
  role: z.enum(["ADMIN", "WRITER", "REVIEWER", "CUSTOMER"]),
  avatarId: z.string().trim().optional(),
});

export interface UserFormState {
  error: string | null;
}

async function wouldRemoveLastAdmin(userId: string) {
  const admins = await prisma.user.count({ where: { role: "ADMIN", isActive: true } });
  if (admins > 1) return false;
  const target = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, isActive: true },
  });
  return target?.role === "ADMIN" && target.isActive;
}

// Killing the Supabase sessions is how a forced logout works now: the access
// token is valid for an hour, but deleting its session row also deletes the
// refresh token that could renew it.
async function revokeSessions(userId: string) {
  await prisma
    .$executeRaw`delete from auth.sessions where user_id = ${userId}::uuid`
    .catch(() => null);
}

export async function saveUserAction(
  _previous: UserFormState,
  formData: FormData,
): Promise<UserFormState> {
  await requireRole("ADMIN");

  const parsed = schema.safeParse({
    id: formData.get("id") || undefined,
    name: formData.get("name"),
    email: formData.get("email"),
    title: formData.get("title"),
    bio: formData.get("bio"),
    role: formData.get("role"),
    avatarId: formData.get("avatarId"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data tidak valid." };
  }

  const input = parsed.data;
  const email = input.email.toLowerCase();
  const isActive = formData.get("isActive") === "on";
  const password = String(formData.get("password") ?? "").trim();

  if (password && password.length < 8) {
    return { error: "Kata sandi minimal 8 karakter." };
  }
  if (!input.id && !password) {
    return { error: "Kata sandi wajib diisi untuk akun baru." };
  }

  const emailClash = await prisma.user.findFirst({
    where: { email, ...(input.id ? { id: { not: input.id } } : {}) },
    select: { id: true },
  });
  if (emailClash) return { error: "Email itu sudah dipakai akun lain." };

  // Never let the last active administrator demote or deactivate themselves out
  // of existence.
  if (input.id && (input.role !== "ADMIN" || !isActive) && (await wouldRemoveLastAdmin(input.id))) {
    return { error: "Ini satu-satunya admin aktif — peran dan statusnya harus tetap." };
  }

  const notifyNewArticles = formData.get("notifyNewArticles") === "on";

  const base = {
    name: input.name,
    email,
    title: input.title || null,
    bio: input.bio || null,
    role: input.role,
    isActive,
    // Only meaningful for CUSTOMER; keep it true by default for readers.
    notifyNewArticles: input.role === "CUSTOMER" ? notifyNewArticles : false,
    avatar: input.avatarId
      ? { connect: { id: input.avatarId } }
      : input.id
        ? { disconnect: true }
        : undefined,
  };

  const supabase = createSupabaseAdminClient();

  if (!input.id) {
    // Supabase Auth holds the credential; the metadata row is keyed by the auth
    // UUID it returns.
    const { data, error } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { name: input.name },
    });
    if (error) {
      return {
        error: /registered|already/i.test(error.message)
          ? "Email itu sudah terdaftar di Supabase Auth."
          : `Gagal membuat akun: ${error.message}`,
      };
    }

    try {
      await prisma.user.create({ data: { id: data.user.id, ...base } });
    } catch {
      // Roll the auth user back so a half-created account cannot sign in.
      await supabase.auth.admin.deleteUser(data.user.id).catch(() => null);
      return { error: "Gagal menyimpan profil pengguna." };
    }

    refreshArticles();
    redirect("/admin/users?saved=1");
  }

  const existing = await prisma.user.findUnique({
    where: { id: input.id },
    select: { email: true, role: true, isActive: true },
  });
  if (!existing) return { error: "Pengguna tidak ditemukan." };

  // Auth first, metadata second: a rejected email or weak password must not
  // leave the two sides disagreeing.
  if (existing.email !== email) {
    const { error } = await supabase.auth.admin.updateUserById(input.id, {
      email,
      email_confirm: true,
    });
    if (error) {
      return {
        error: /registered|already/i.test(error.message)
          ? "Email itu sudah terdaftar di Supabase Auth."
          : `Gagal mengubah email: ${error.message}`,
      };
    }
  }

  if (password) {
    const { error } = await supabase.auth.admin.updateUserById(input.id, { password });
    if (error) return { error: `Gagal mengubah kata sandi: ${error.message}` };
  }

  await prisma.user.update({ where: { id: input.id }, data: base });

  // Deactivation must end any live session immediately; a role change is read
  // from this table on the next request, so it needs no extra step.
  if (existing.isActive && !isActive) {
    await revokeSessions(input.id);
  }

  refreshArticles();
  redirect("/admin/users?saved=1");
}

export async function revokeSessionsAction(formData: FormData) {
  await requireRole("ADMIN");
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  await revokeSessions(id);
  redirect("/admin/users?sessions=1");
}

export async function deleteUserAction(formData: FormData) {
  await requireRole("ADMIN");
  const current = await getCurrentUser();
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  if (id === current.id) redirect("/admin/users?error=self");
  if (await wouldRemoveLastAdmin(id)) redirect("/admin/users?error=lastadmin");

  // Authors are referenced by articles (required relation), so deactivate rather
  // than delete when the account owns content.
  const authored = await prisma.article.count({ where: { authorId: id } });
  if (authored > 0) {
    await prisma.user.update({ where: { id }, data: { isActive: false } });
    await revokeSessions(id);
    redirect("/admin/users?error=deactivated");
  }

  await prisma.user.delete({ where: { id } }).catch(() => null);
  await createSupabaseAdminClient()
    .auth.admin.deleteUser(id)
    .catch(() => null);
  redirect("/admin/users");
}
