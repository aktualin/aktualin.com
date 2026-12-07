"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, requireRole } from "@/lib/auth/dal";
import { revokeAllForUser } from "@/lib/auth/refresh";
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

  const base = {
    name: input.name,
    email,
    title: input.title || null,
    bio: input.bio || null,
    role: input.role,
    isActive,
    avatar: input.avatarId
      ? { connect: { id: input.avatarId } }
      : input.id
        ? { disconnect: true }
        : undefined,
  };

  if (input.id) {
    const existing = await prisma.user.findUnique({
      where: { id: input.id },
      select: { role: true, isActive: true },
    });
    if (!existing) return { error: "Pengguna tidak ditemukan." };

    await prisma.user.update({
      where: { id: input.id },
      data: base,
    });

    // A role change or deactivation must cut existing sessions immediately,
    // because the access token still carries the old role.
    const accessChanged = existing.role !== input.role || existing.isActive !== isActive;
    if (accessChanged) {
      await prisma.user.update({
        where: { id: input.id },
        data: { sessionVersion: { increment: 1 } },
      });
      await revokeAllForUser(input.id);
    }
  } else {
    // Invite-only: the row exists before the person ever signs in. Their first
    // Sign in with Vercel whose email matches this row binds the identity.
    await prisma.user.create({ data: base });
  }

  refreshArticles();
  redirect("/admin/users?saved=1");
}

export async function unlinkVercelAction(formData: FormData) {
  await requireRole("ADMIN");
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  await prisma.user.update({
    where: { id },
    data: { vercelUserId: null, sessionVersion: { increment: 1 } },
  });
  await revokeAllForUser(id);
  redirect("/admin/users?unlinked=1");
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
    await revokeAllForUser(id);
    redirect("/admin/users?error=deactivated");
  }

  await prisma.user.delete({ where: { id } }).catch(() => null);
  redirect("/admin/users");
}
