import { z } from "zod";
import { getApiUser } from "@/lib/auth/dal";
import { VIDEO_LIMITS, videoStorageKey } from "@/lib/admin/media-upload";
import { presignPut } from "@/lib/storage";

// Step 1 of the video upload: hand the browser a short-lived URL to PUT to Supabase Storage
// directly. Nothing is written to the database until /complete confirms the
// object really exists.
const bodySchema = z.object({
  filename: z.string().min(1),
  contentType: z.string().min(1),
  byteSize: z.number().int().positive(),
});

export async function POST(request: Request) {
  const user = await getApiUser("ADMIN", "WRITER", "REVIEWER");
  if (!user) return Response.json({ error: "Tidak berwenang." }, { status: 401 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Permintaan tidak valid." }, { status: 400 });
  }

  const { filename, contentType, byteSize } = parsed.data;

  if (!VIDEO_LIMITS.types.has(contentType)) {
    return Response.json({ error: "Hanya MP4 atau WebM." }, { status: 415 });
  }
  if (byteSize > VIDEO_LIMITS.maxBytes) {
    return Response.json({ error: "Video melebihi 200 MB." }, { status: 413 });
  }

  const storageKey = videoStorageKey(filename);
  const uploadUrl = await presignPut({ key: storageKey, contentType });

  return Response.json({ uploadUrl, storageKey });
}
