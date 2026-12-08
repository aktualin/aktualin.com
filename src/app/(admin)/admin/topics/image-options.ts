import "server-only";
import { prisma } from "@/lib/prisma";

// Image assets for the hero picker, newest first.
export async function loadImageOptions() {
  const rows = await prisma.mediaAsset.findMany({
    where: { kind: "IMAGE" },
    orderBy: { createdAt: "desc" },
    select: { id: true, handle: true, alt: true, url: true },
  });
  return rows.map((row) => ({
    id: row.id,
    label: row.alt?.trim() ? `${row.alt} · ${row.handle}` : row.handle,
    url: row.url,
  }));
}
