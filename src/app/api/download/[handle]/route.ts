import { prisma } from "@/lib/prisma";

// Public download endpoint for FILE attachments. It counts the hit and then
// redirects to the object in Supabase Storage; the bucket is public, so no
// storage key or credential is ever exposed to the reader. The `download`
// query makes Supabase answer with Content-Disposition: attachment and the
// original filename, which is why the redirect is preferred over proxying
// bytes through the app.
// No `dynamic` segment export: cacheComponents rejects it in this Next
// version. Reading params + incrementing the counter keeps it per-request.

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ handle: string }> },
) {
  const { handle } = await params;

  const asset = await prisma.mediaAsset.findUnique({
    where: { handle },
    select: { id: true, kind: true, url: true, alt: true },
  });

  if (!asset || asset.kind !== "FILE") {
    return Response.json({ error: "Berkas tidak ditemukan." }, { status: 404 });
  }

  await prisma.mediaAsset
    .update({ where: { id: asset.id }, data: { downloadCount: { increment: 1 } } })
    .catch(() => null);

  let target: URL;
  try {
    target = new URL(asset.url);
  } catch {
    return Response.json({ error: "Berkas tidak ditemukan." }, { status: 404 });
  }

  const filename = (asset.alt || handle).replace(/[\r\n"]/g, "").slice(0, 180);
  if (!target.searchParams.has("download")) {
    target.searchParams.set("download", filename || handle);
  }

  return Response.redirect(target.toString(), 302);
}
