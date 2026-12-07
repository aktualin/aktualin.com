import "server-only";
import { randomBytes } from "node:crypto";
import sharp from "sharp";
import { prisma } from "@/lib/prisma";
import { buildStorageKey, contentHash, putObject } from "@/lib/storage";

// Shared by the upload Route Handlers: image bytes get re-encoded here, video
// bytes never travel through the server. Handles are derived from the filename
// and kept unique, because a handle is typed into Markdown by hand.

const IMAGE_TYPES = new Set(["jpeg", "png", "webp", "avif", "gif", "tiff"]);
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_VIDEO_BYTES = 200 * 1024 * 1024;
const MAX_IMAGE_WIDTH = 1600;

export const VIDEO_TYPES = new Set(["video/mp4", "video/webm"]);

function baseName(filename: string) {
  return filename
    .replace(/\.[^.]+$/, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase()
    .slice(0, 40) || "aset";
}

export async function uniqueHandle(filename: string) {
  const root = baseName(filename);
  let candidate = root;
  for (let n = 2; ; n += 1) {
    const clash = await prisma.mediaAsset.findUnique({
      where: { handle: candidate },
      select: { id: true },
    });
    if (!clash) return candidate;
    candidate = `${root}-${n}`;
  }
}

// Re-encodes every upload to one WebP at <=1600px. The original is not kept:
// one asset per photo keeps storageKey unique and the media grid honest.
export async function ingestImage(file: File, uploadedById: string) {
  if (file.size > MAX_IMAGE_BYTES) {
    return { error: "Gambar melebihi 10 MB." } as const;
  }

  const input = Buffer.from(await file.arrayBuffer());

  let format: string | undefined;
  try {
    format = (await sharp(input).metadata()).format;
  } catch {
    return { error: "Berkas bukan gambar yang valid." } as const;
  }
  if (!format || !IMAGE_TYPES.has(format)) {
    return { error: `Format ${format ?? "tidak dikenal"} tidak didukung.` } as const;
  }

  const output = await sharp(input)
    .rotate()
    .resize({ width: MAX_IMAGE_WIDTH, withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer();

  const meta = await sharp(output).metadata();
  const hash = contentHash(output);
  const storageKey = buildStorageKey({
    kind: "image",
    basename: baseName(file.name),
    hash,
    ext: "webp",
  });

  const url = await putObject({ key: storageKey, body: output, contentType: "image/webp" });
  const handle = await uniqueHandle(file.name);

  const asset = await prisma.mediaAsset.create({
    data: {
      kind: "IMAGE",
      url,
      storageKey,
      mimeType: "image/webp",
      byteSize: output.byteLength,
      alt: "",
      width: meta.width ?? null,
      height: meta.height ?? null,
      handle,
      uploadedById,
    },
  });

  return { asset } as const;
}

export function videoStorageKey(filename: string) {
  // The content hash cannot exist before the browser uploads, so use a random
  // suffix: keys only need to be unique and immutable, not derived from bytes.
  return buildStorageKey({
    kind: "video",
    basename: baseName(filename),
    hash: randomBytes(4).toString("hex"),
    ext: filename.toLowerCase().endsWith(".webm") ? "webm" : "mp4",
  });
}

export const VIDEO_LIMITS = {
  maxBytes: MAX_VIDEO_BYTES,
  types: VIDEO_TYPES,
};
