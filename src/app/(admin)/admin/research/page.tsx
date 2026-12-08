import { connection } from "next/server";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/dal";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AdminHeader } from "../components/admin-shell";

export default async function AdminResearchPage() {
  await connection();
  await requireRole("ADMIN", "WRITER", "REVIEWER");
  const researches = await prisma.research.findMany({
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      slug: true,
      title: true,
      status: true,
      access: true,
      updatedAt: true,
    },
  });

  return (
    <div>
      <AdminHeader
        title="Riset"
        description="Kelola produk riset premium, status publikasi, dan tingkat akses."
        action={
          <Button asChild>
            <Link href="/admin/research/new">Riset baru</Link>
          </Button>
        }
      />
      {researches.length === 0 ? (
        <p className="mt-8 text-sm text-ink-muted">Belum ada riset.</p>
      ) : (
        <div className="mt-6 divide-y divide-line border-y border-line">
          {researches.map((research) => (
            <article key={research.id} className="flex items-center gap-4 py-4">
              <div className="min-w-0 flex-1">
                <Link
                  href={`/admin/research/${research.id}`}
                  className="font-bold hover:text-brand"
                >
                  {research.title}
                </Link>
                <p className="mt-1 font-mono text-xs text-ink-muted">
                  /research/{research.slug}
                </p>
              </div>
              <Badge variant={research.status === "PUBLISHED" ? "default" : "secondary"}>
                {research.status}
              </Badge>
              <Badge variant="outline">{research.access}</Badge>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
