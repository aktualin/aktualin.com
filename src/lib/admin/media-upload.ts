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

// Non-image attachments. The allowlist is deliberately explicit: an uploaded
// file is served back from object storage, so anything active (HTML, SVG with
// scripts, executables) must never be accepted here.
export const FILE_TYPES = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/csv",
  "application/csv",
  "application/vnd.ms-excel",
  "application/zip",
  "application/x-zip-compressed",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/gif",
  "image/tiff",
]);

const MAX_FILE_BYTES = 25 * 1024 * 1024;

const FILE_EXTENSIONS: Record<string, string> = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
  "text/csv": "csv",
  "application/csv": "csv",
  "application/vnd.ms-excel": "csv",
  "application/zip": "zip",
  "application/x-zip-compressed": "zip",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/gif": "gif",
  "image/tiff": "tiff",
};

function fileExtension(filename: string, mimeType: string) {
  const fromName = /\.([a-z0-9]{1,8})$/i.exec(filename)?.[1]?.toLowerCase();
  return fromName && /^[a-z0-9]+$/.test(fromName)
    ? fromName
    : (FILE_EXTENSIONS[mimeType] ?? "bin");
}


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

// Non-image attachments are stored byte-for-byte. They never go through sharp,
// and the extension follows the declared MIME so the stored object downloads
// with a predictable name.
export async function ingestFile(file: File, uploadedById: string) {
  if (file.size <= 0) {
    return { error: "Berkas kosong." } as const;
  }
  if (file.size > MAX_FILE_BYTES) {
    return { error: "Berkas melebihi 25 MB." } as const;
  }

  const mimeType = file.type.toLowerCase();
  if (!FILE_TYPES.has(mimeType)) {
    return {
      error: `Tipe berkas ${file.type || "tidak dikenal"} tidak diizinkan. Gunakan PDF, DOCX, XLSX, PPTX, CSV, ZIP, atau gambar.`,
    } as const;
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const date = new Date();
  const hash = contentHash(bytes);
  const storageKey =
    `file/${date.getUTCFullYear()}/${String(date.getUTCMonth() + 1).padStart(2, "0")}/` +
    `${baseName(file.name)}-${hash}.${fileExtension(file.name, mimeType)}`;

  const url = await putObject({ key: storageKey, body: bytes, contentType: mimeType });
  const handle = await uniqueHandle(file.name);

  const asset = await prisma.mediaAsset.create({
    data: {
      kind: "FILE",
      url,
      storageKey,
      mimeType,
      byteSize: bytes.byteLength,
      // The download card reads alt as the original filename; keep it verbatim
      // (truncated well below the column's practical limits).
      alt: file.name.slice(0, 300),
      handle,
      uploadedById,
    },
  });

  return { asset } as const;
}

export const FILE_LIMITS = {
  maxBytes: MAX_FILE_BYTES,
  types: FILE_TYPES,
  accept: [...FILE_TYPES].join(","),
};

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
