import { z } from "zod";
import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { getApiUser } from "@/lib/auth/dal";
import { uniqueHandle } from "@/lib/admin/media-upload";

export async function GET() {
  const user = await getApiUser("ADMIN", "WRITER", "REVIEWER");
  if (!user) return Response.json({ error: "Tidak berwenang." }, { status: 401 });
  const media = await prisma.mediaAsset.findMany({
    orderBy: { createdAt: "desc" },
    select: { id: true, kind: true, url: true, handle: true, alt: true, caption: true, credit: true, width: true, height: true },
  });
  return Response.json({ data: media });
}

const urlSchema = z.object({
  url: z.string().url(),
  alt: z.string().trim().max(300).optional(),
});

export async function POST(request: Request) {
  const user = await getApiUser("ADMIN", "WRITER", "REVIEWER");
  if (!user) return Response.json({ error: "Tidak berwenang." }, { status: 401 });
  const parsed = urlSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "URL media tidak valid." }, { status: 400 });
  if (!/^https?:\/\//i.test(parsed.data.url)) {
    return Response.json({ error: "Gunakan URL HTTP atau HTTPS." }, { status: 400 });
  }
  const hash = createHash("sha256").update(parsed.data.url).digest("hex").slice(0, 12);
  const storageKey = `url/${hash}`;
  const existing = await prisma.mediaAsset.findUnique({ where: { storageKey } });
  if (existing) return Response.json({ data: existing }, { status: 200 });
  const asset = await prisma.mediaAsset.create({
    data: {
      kind: "IMAGE",
      url: parsed.data.url,
      storageKey,
      mimeType: "image/unknown",
      byteSize: 0,
      alt: parsed.data.alt ?? "",
      handle: await uniqueHandle(`url-${hash}`),
      uploadedById: user.id,
    },
  });
  return Response.json({ data: asset }, { status: 201 });
}
