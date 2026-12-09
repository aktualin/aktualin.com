import { connection } from "next/server";

export const instant = false;

import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/dal";
import { AdminHeader } from "../../components/admin-shell";
import { UserForm } from "../user-form";

export default async function NewUserPage() {
  await connection();
  await requireRole("ADMIN");

  const images = await prisma.mediaAsset.findMany({
    where: { kind: "IMAGE" },
    orderBy: { createdAt: "desc" },
    select: { id: true, handle: true, alt: true },
  });

  return (
    <div className="max-w-2xl">
      <AdminHeader title="Pengguna baru" />
      <div className="rounded-xl border border-line bg-surface p-6">
        <UserForm
          values={{
            name: "",
            email: "",
            title: "",
            bio: "",
            role: "WRITER",
            avatarId: null,
            isActive: true,
            notifyNewArticles: true,
          }}
          images={images.map((i) => ({ id: i.id, label: i.alt?.trim() ? `${i.alt} · ${i.handle}` : i.handle }))}
        />
      </div>
    </div>
  );
}
