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
import { deleteTopicAction } from "./actions";

export default async function AdminTopicsPage() {
  await connection();
  await requireRole("ADMIN");

  const topics = await prisma.topic.findMany({
    orderBy: [{ order: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      slug: true,
      order: true,
      isFeatured: true,
      accentColor: true,
      _count: { select: { articles: true } },
    },
  });

  return (
    <div>
      <AdminHeader
        title="Topik"
        description="Koleksi lintas-kategori dengan halaman sendiri."
        action={
          <Button asChild>
            <Link href="/admin/topics/new">Topik baru</Link>
          </Button>
        }
      />

      <div className="overflow-hidden rounded-xl border border-line bg-surface">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nama</TableHead>
              <TableHead>Artikel</TableHead>
              <TableHead>Urutan</TableHead>
              <TableHead>Beranda</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {topics.map((topic) => (
              <TableRow key={topic.id}>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <span
                      className="size-3 shrink-0 rounded-full border border-line"
                      style={{ backgroundColor: topic.accentColor }}
                      aria-hidden
                    />
                    <Link
                      href={`/admin/topics/${topic.id}`}
                      className="font-semibold hover:text-brand"
                    >
                      {topic.name}
                    </Link>
                  </div>
                  <div className="font-mono text-xs text-ink-muted">/topik/{topic.slug}</div>
                </TableCell>
                <TableCell className="text-ink-soft">{topic._count.articles}</TableCell>
                <TableCell className="text-ink-soft">{topic.order}</TableCell>
                <TableCell>
                  {topic.isFeatured ? <Badge>Tampil</Badge> : <span className="text-ink-muted">—</span>}
                </TableCell>
                <TableCell className="text-right">
                  <DeleteButton
                    action={deleteTopicAction}
                    id={topic.id}
                    title={`Hapus topik "${topic.name}"?`}
                    description="Artikel yang menandai topik ini tidak terhapus, hanya kaitannya."
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
