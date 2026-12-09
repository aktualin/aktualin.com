import { connection } from "next/server";

export const instant = false;

import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/dal";
import { AdminHeader } from "../../components/admin-shell";
import { UserForm } from "../user-form";

export default async function EditUserPage({ params }: PageProps<"/admin/users/[id]">) {
  await connection();
  await requireRole("ADMIN");
  const { id } = await params;

  const [user, images] = await Promise.all([
    prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
        title: true,
        bio: true,
        role: true,
        avatarId: true,
        isActive: true,
        lastLoginAt: true,
        notifyNewArticles: true,
      },
    }),
    prisma.mediaAsset.findMany({
      where: { kind: "IMAGE" },
      orderBy: { createdAt: "desc" },
      select: { id: true, handle: true, alt: true, url: true },
    }),
  ]);

  if (!user) notFound();

  return (
    <div className="max-w-2xl">
      <AdminHeader
        title="Ubah pengguna"
        description={`${user.email} · ${
          user.lastLoginAt
            ? `terakhir masuk ${user.lastLoginAt.toLocaleDateString("id-ID")}`
            : "belum pernah masuk"
        }`}
      />
      <div className="rounded-xl border border-line bg-surface p-6">
        <UserForm
          values={{
            id: user.id,
            name: user.name,
            email: user.email,
            title: user.title ?? "",
            bio: user.bio ?? "",
            role: user.role as "ADMIN" | "WRITER" | "REVIEWER" | "CUSTOMER",
            avatarId: user.avatarId,
            isActive: user.isActive,
            notifyNewArticles: user.notifyNewArticles,
          }}
          images={images.map((i) => ({ id: i.id, label: i.alt?.trim() ? `${i.alt} · ${i.handle}` : i.handle, url: i.url }))}
        />
      </div>
    </div>
  );
}
