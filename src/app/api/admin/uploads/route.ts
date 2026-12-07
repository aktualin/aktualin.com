import { getApiUser } from "@/lib/auth/dal";
import { ingestImage } from "@/lib/admin/media-upload";
import { invalidateMedia } from "@/lib/revalidate";

// Images only, and small enough to buffer. Video goes through the presign route
// instead, because a 40 MB clip through a Route Handler is the kind of thing
// that gets discovered in production.
export async function POST(request: Request) {
  const user = await getApiUser("ADMIN", "WRITER", "REVIEWER");
  if (!user) return Response.json({ error: "Tidak berwenang." }, { status: 401 });

  const form = await request.formData();
  const file = form.get("file");

  if (!(file instanceof File)) {
    return Response.json({ error: "Tidak ada berkas yang dikirim." }, { status: 400 });
  }

  const result = await ingestImage(file, user.id);
  if ("error" in result) {
    return Response.json({ error: result.error }, { status: 400 });
  }

  invalidateMedia();
  return Response.json({ data: result.asset }, { status: 201 });
}
