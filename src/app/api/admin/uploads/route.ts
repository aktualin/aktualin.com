import { getApiUser } from "@/lib/auth/dal";
import { ingestFile, ingestImage } from "@/lib/admin/media-upload";
import { invalidateMedia } from "@/lib/revalidate";

// Images are re-encoded; non-image attachments (PDF, Office, CSV, ZIP, raw
// images) are stored byte-for-byte. Both are small enough to buffer here.
// Video goes through the presign route instead, because a 40 MB clip through a
// Route Handler is the kind of thing that gets discovered in production.
export async function POST(request: Request) {
  const user = await getApiUser("ADMIN", "WRITER", "REVIEWER");
  if (!user) return Response.json({ error: "Tidak berwenang." }, { status: 401 });

  const form = await request.formData();
  const file = form.get("file");

  if (!(file instanceof File)) {
    return Response.json({ error: "Tidak ada berkas yang dikirim." }, { status: 400 });
  }

  // An explicit FILE kind wins, so the admin uploader can store a raw image as
  // a downloadable attachment without it being re-encoded to WebP.
  const requestedKind = String(form.get("kind") ?? "").toUpperCase();
  const isFile = requestedKind === "FILE" || !file.type.startsWith("image/");

  const result = isFile
    ? await ingestFile(file, user.id)
    : await ingestImage(file, user.id);

  if ("error" in result) {
    return Response.json({ error: result.error }, { status: 400 });
  }

  invalidateMedia();
  return Response.json({ data: result.asset }, { status: 201 });
}
