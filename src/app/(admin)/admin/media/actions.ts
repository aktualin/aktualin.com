"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/dal";
import { refreshMedia } from "@/lib/revalidate";

const mediaSchema = z.object({
  id: z.string().min(1),
  alt: z.string().max(300).default(""),
  caption: z.string().max(300).default(""),
  credit: z.string().max(200).default(""),
  handle: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]+$/, "Handle hanya boleh huruf kecil, angka, dan tanda hubung.")
    .max(60),
});

export async function updateMediaAction(formData: FormData) {
  await requireRole("ADMIN", "WRITER", "REVIEWER");

  const parsed = mediaSchema.safeParse({
    id: formData.get("id"),
    alt: formData.get("alt") ?? "",
    caption: formData.get("caption") ?? "",
    credit: formData.get("credit") ?? "",
    handle: formData.get("handle"),
  });

  if (!parsed.success) {
    redirect("/admin/media?error=handle");
  }

  const { id, alt, caption, credit, handle } = parsed.data;

  // A handle is a key typed into Markdown by hand: renaming it would silently
  // break every article that embeds it, so only accept a handle that is either
  // unchanged or unused.
  const clash = await prisma.mediaAsset.findFirst({
    where: { handle, id: { not: id } },
    select: { id: true },
  });
  if (clash) redirect("/admin/media?error=handle");

  await prisma.mediaAsset.update({
    where: { id },
    data: {
      alt,
      caption: caption || null,
      credit: credit || null,
      handle,
    },
  });

  refreshMedia();
  redirect("/admin/media?saved=1");
}

export async function deleteMediaAction(formData: FormData) {
  await requireRole("ADMIN");
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  // The object left in Supabase Storage is deliberate: deleting bytes is irreversible and a
  // mistaken delete here should be recoverable by re-creating the row.
  await prisma.mediaAsset.delete({ where: { id } }).catch(() => null);
  refreshMedia();
  redirect("/admin/media");
}
