import { connection } from "next/server";

export const instant = false;

import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/dal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DeleteButton } from "../components/delete-button";
import { AdminHeader } from "../components/admin-shell";
import { deleteUserAction, unlinkVercelAction } from "./actions";

const ROLE_LABEL: Record<string, string> = {
  ADMIN: "Administrator",
  WRITER: "Penulis",
  REVIEWER: "Peninjau",
  CUSTOMER: "Pembaca",
};

const ERRORS: Record<string, string> = {
  self: "Anda tidak bisa menghapus akun sendiri.",
  lastadmin: "Ini satu-satunya admin aktif.",
  deactivated: "Akun punya artikel, jadi dinonaktifkan alih-alih dihapus.",
};

const NOTICES: Record<string, string> = {
  saved: "Pengguna disimpan.",
  unlinked: "Tautan Vercel dilepas. Login berikutnya akan menautkan ulang lewat email.",
};

export default async function AdminUsersPage({ searchParams }: PageProps<"/admin/users">) {
  await connection();
  await requireRole("ADMIN");
  const { error, saved, unlinked } = await searchParams;
  const errorKey = Array.isArray(error) ? error[0] : error;
  const noticeKey = saved ? "saved" : unlinked ? "unlinked" : null;

  const users = await prisma.user.findMany({
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      vercelUserId: true,
      _count: { select: { articles: true } },
    },
  });

  return (
    <div>
      <AdminHeader
        title="Pengguna"
        description="Akun redaksi dan perannya."
        action={
          <Button asChild>
            <Link href="/admin/users/new">Pengguna baru</Link>
          </Button>
        }
      />

      {errorKey && ERRORS[errorKey] && (
        <p role="alert" className="mb-4 rounded-lg border border-brand/30 bg-brand/5 px-4 py-2 text-sm font-medium text-brand">
          {ERRORS[errorKey]}
        </p>
      )}

      {noticeKey && NOTICES[noticeKey] && (
        <p role="status" className="mb-4 rounded-lg border border-line bg-surface-muted px-4 py-2 text-sm font-medium text-ink">
          {NOTICES[noticeKey]}
        </p>
      )}

      <div className="overflow-hidden rounded-xl border border-line bg-surface">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nama</TableHead>
              <TableHead>Peran</TableHead>
              <TableHead>Artikel</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((user) => (
              <TableRow key={user.id}>
                <TableCell>
                  <Link href={`/admin/users/${user.id}`} className="font-semibold hover:text-brand">
                    {user.name}
                  </Link>
                  <div className="text-xs text-ink-muted">{user.email}</div>
                </TableCell>
                <TableCell className="text-ink-soft">{ROLE_LABEL[user.role] ?? user.role}</TableCell>
                <TableCell className="text-ink-soft">{user._count.articles}</TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    <Badge variant={user.isActive ? "default" : "secondary"}>
                      {user.isActive ? "Aktif" : "Nonaktif"}
                    </Badge>
                    <Badge variant={user.vercelUserId ? "outline" : "secondary"}>
                      {user.vercelUserId ? "Tertaut Vercel" : "Belum tertaut"}
                    </Badge>
                  </div>
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex items-center justify-end gap-2">
                    {user.vercelUserId && (
                      <form action={unlinkVercelAction}>
                        <input type="hidden" name="id" value={user.id} />
                        <Button type="submit" variant="outline" size="sm">
                          Lepas tautan
                        </Button>
                      </form>
                    )}
                    <DeleteButton
                      action={deleteUserAction}
                      id={user.id}
                      title={`Hapus "${user.name}"?`}
                      description="Akun yang punya artikel akan dinonaktifkan, bukan dihapus."
                    />
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
