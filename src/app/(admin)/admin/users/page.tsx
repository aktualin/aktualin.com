import { connection } from "next/server";

export const instant = false;

import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/dal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DeleteButton } from "../components/delete-button";
import { AdminHeader } from "../components/admin-shell";
import {
  DataTable,
  type DataTableColumn,
  type DataTableRow,
} from "../components/data-table";
import { deleteUserAction, revokeSessionsAction } from "./actions";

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
  sessions: "Semua sesi pengguna itu sudah dikeluarkan.",
};

const COLUMNS: DataTableColumn[] = [
  { key: "name", header: "Nama", sortable: true },
  { key: "role", header: "Peran", sortable: true },
  { key: "articles", header: "Artikel", sortable: true },
  { key: "status", header: "Status", sortable: true },
  { key: "actions", header: "Aksi", align: "right" },
];

export default async function AdminUsersPage({ searchParams }: PageProps<"/admin/users">) {
  await connection();
  await requireRole("ADMIN");
  const { error, saved, sessions } = await searchParams;
  const errorKey = Array.isArray(error) ? error[0] : error;
  const noticeKey = saved ? "saved" : sessions ? "sessions" : null;

  const users = await prisma.user.findMany({
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      lastLoginAt: true,
      _count: { select: { articles: true } },
    },
  });

  const rows: DataTableRow[] = users.map((user) => {
    const roleLabel = ROLE_LABEL[user.role] ?? user.role;
    const statusLabel = user.isActive ? "Aktif" : "Nonaktif";
    return {
      id: user.id,
      searchText: [user.name, user.email, roleLabel, statusLabel].join(" "),
      sortValues: {
        name: user.name,
        role: roleLabel,
        articles: user._count.articles,
        status: statusLabel,
      },
      cells: {
        name: (
          <>
            <Link
              href={`/admin/users/${user.id}`}
              className="font-semibold hover:text-brand"
            >
              {user.name}
            </Link>
            <div className="text-xs text-ink-muted">{user.email}</div>
          </>
        ),
        role: <span className="text-ink-soft">{roleLabel}</span>,
        articles: <span className="text-ink-soft">{user._count.articles}</span>,
        status: (
          <div className="flex flex-wrap gap-1">
            <Badge variant={user.isActive ? "default" : "secondary"}>
              {statusLabel}
            </Badge>
            {user.lastLoginAt ? (
              <Badge variant="outline">Pernah masuk</Badge>
            ) : (
              <Badge variant="secondary">Belum masuk</Badge>
            )}
          </div>
        ),
        actions: (
          <div className="flex items-center justify-end gap-2">
            <form action={revokeSessionsAction}>
              <input type="hidden" name="id" value={user.id} />
              <Button type="submit" variant="outline" size="sm">
                Keluarkan sesi
              </Button>
            </form>
            <DeleteButton
              action={deleteUserAction}
              id={user.id}
              title={`Hapus "${user.name}"?`}
              description="Akun yang punya artikel akan dinonaktifkan, bukan dihapus."
            />
          </div>
        ),
      },
    };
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

      <DataTable
        columns={COLUMNS}
        rows={rows}
        searchPlaceholder="Cari nama, email, peran…"
        emptyMessage="Tidak ada pengguna yang cocok."
        initialSort={{ key: "name", direction: "asc" }}
      />
    </div>
  );
}
