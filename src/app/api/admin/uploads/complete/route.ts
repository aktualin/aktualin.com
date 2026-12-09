import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getApiUser } from "@/lib/auth/dal";
import { uniqueHandle, FILE_LIMITS } from "@/lib/admin/media-upload";
import { headObject, publicUrl } from "@/lib/storage";
import { invalidateMedia } from "@/lib/revalidate";

// Step 2 of the video upload. The browser says "I uploaded it"; we ask Supabase Storage
// instead of believing it, and only then create the MediaAsset row.
const bodySchema = z.object({
  storageKey: z.string().min(1),
  filename: z.string().min(1),
  contentType: z.string().min(1),
  // VIDEO is the original use of this endpoint; FILE lets an attachment be
  // uploaded straight to storage and recorded the same verified way.
  kind: z.enum(["VIDEO", "FILE"]).default("VIDEO"),
  durationMs: z.number().int().positive().max(60 * 60 * 1000).optional(),
});

export async function POST(request: Request) {
  const user = await getApiUser("ADMIN", "WRITER", "REVIEWER");
  if (!user) return Response.json({ error: "Tidak berwenang." }, { status: 401 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Permintaan tidak valid." }, { status: 400 });
  }

  const { storageKey, filename, contentType, kind, durationMs } = parsed.data;

  const head = await headObject(storageKey);
  if (!head) {
    return Response.json({ error: "Objek tidak ditemukan di penyimpanan." }, { status: 404 });
  }

  const byteSize = head.ContentLength ?? 0;
  if (byteSize <= 0) {
    return Response.json({ error: "Objek kosong." }, { status: 400 });
  }

  if (kind === "FILE") {
    if (!FILE_LIMITS.types.has(contentType)) {
      return Response.json({ error: "Tipe berkas tidak diizinkan." }, { status: 415 });
    }
    if (byteSize > FILE_LIMITS.maxBytes) {
      return Response.json({ error: "Berkas melebihi 25 MB." }, { status: 413 });
    }
  }

  const existing = await prisma.mediaAsset.findUnique({
    where: { storageKey },
    select: { id: true },
  });
  if (existing) {
    return Response.json({ error: "Aset ini sudah tercatat." }, { status: 409 });
  }

  const asset = await prisma.mediaAsset.create({
    data: {
      kind,
      url: publicUrl(storageKey),
      storageKey,
      mimeType: contentType,
      byteSize,
      alt: kind === "FILE" ? filename.slice(0, 300) : "",
      durationMs: kind === "VIDEO" ? (durationMs ?? null) : null,
      handle: await uniqueHandle(filename),
      uploadedById: user.id,
    },
  });

  invalidateMedia();
  return Response.json({ data: asset }, { status: 201 });
}
