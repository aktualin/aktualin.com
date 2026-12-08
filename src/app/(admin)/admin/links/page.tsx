import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/dal";
import { LinksEditor } from "./links-editor";
import type { LinkGroupDraft, LinksDraft } from "./actions";

// Sibling navigations between admin pages are validated individually, so each
// page opts out of instant navigation on its own.
export const instant = false;

export default async function LinksPage() {
  await connection();
  await requireRole("ADMIN");

  // Every row, including inactive ones: the editor is where they get turned
  // back on, so hiding them would make them impossible to restore.
  const [rows, pages] = await Promise.all([
    prisma.linkGroup.findMany({
      orderBy: [{ placement: "asc" }, { order: "asc" }],
      select: {
        placement: true,
        heading: true,
        isActive: true,
        items: {
          orderBy: { order: "asc" },
          select: {
            label: true,
            href: true,
            icon: true,
            isExternal: true,
            isActive: true,
          },
        },
      },
    }),
    prisma.page.findMany({
      orderBy: { title: "asc" },
      select: { slug: true, title: true },
    }),
  ]);

  const initial: LinksDraft = { FOOTER: [], SOCIAL: [], UTILITY: [], SHARE: [] };
  for (const row of rows) {
    const group: LinkGroupDraft = {
      heading: row.heading ?? "",
      isActive: row.isActive,
      items: row.items.map((item) => ({
        label: item.label,
        href: item.href,
        icon: item.icon ?? "",
        isExternal: item.isExternal,
        isActive: item.isActive,
      })),
    };
    initial[row.placement].push(group);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Tautan</h1>
        <p className="mt-1 max-w-2xl text-sm text-ink-muted">
          Navigasi kaki situs, ikon media sosial, tautan bilah atas, dan tombol
          bagikan artikel. Tidak ada bawaan di kode: apa yang tersimpan di sini
          adalah apa yang tampil.
        </p>
      </div>

      <LinksEditor initial={initial} pages={pages} />
    </div>
  );
}
