import "server-only";
import { prisma } from "@/lib/prisma";

// Options for the article editor's selects. Admin-only, so it reads Prisma
// directly: the public content layer deliberately hides drafts and inactive
// rows.
export async function loadEditorOptions() {
  const [categories, authors, topics, media] = await Promise.all([
    prisma.category.findMany({
      orderBy: [{ parentId: "asc" }, { order: "asc" }, { name: "asc" }],
      select: { id: true, name: true, parentId: true },
    }),
    prisma.user.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, role: true },
    }),
    prisma.topic.findMany({ orderBy: { order: "asc" }, select: { id: true, name: true } }),
    prisma.mediaAsset.findMany({
      orderBy: { createdAt: "desc" },
      select: { id: true, handle: true, alt: true, kind: true, url: true },
    }),
  ]);

  const label = (item: { handle: string; alt: string }) =>
    item.alt?.trim() ? `${item.alt} · ${item.handle}` : item.handle;

  return {
    categories: categories.map((category) => ({
      id: category.id,
      name: category.parentId
        ? `— ${category.name}`
        : category.name,
    })),
    authors,
    topics,
    images: media
      .filter((item) => item.kind === "IMAGE")
      .map((item) => ({ id: item.id, handle: item.handle, label: label(item), url: item.url })),
    media: media.map((item) => ({
      id: item.id,
      handle: item.handle,
      label: `${label(item)}${item.kind === "VIDEO" ? " (video)" : ""}`,
      kind: item.kind,
    })),
  };
}

// The <input type="datetime-local"> value has no timezone. Formatting with the
// server's local clock keeps what the editor sees and what they save in the
// same timezone.
export function toDateTimeLocal(date: Date | null) {
  if (!date) return "";
  const pad = (value: number) => String(value).padStart(2, "0");
  const wib = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  return `${wib.getUTCFullYear()}-${pad(wib.getUTCMonth() + 1)}-${pad(wib.getUTCDate())}T${pad(
    wib.getUTCHours(),
  )}:${pad(wib.getUTCMinutes())}`;
}
