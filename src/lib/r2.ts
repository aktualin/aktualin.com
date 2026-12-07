import {
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createHash } from "node:crypto";

// Cloudflare R2 speaks the S3 API. One env var carries both the account
// endpoint and the bucket name: https://<account>.r2.cloudflarestorage.com/<bucket>

function parseR2Config() {
  const raw = process.env.CLOUDFLARE_S3_API;
  if (!raw) throw new Error("CLOUDFLARE_S3_API is not set");

  const publicBase = process.env.CLOUDFLARE_S3_CUSTOM_DOMAIN;
  if (!publicBase) throw new Error("CLOUDFLARE_S3_CUSTOM_DOMAIN is not set");

  const accessKeyId = process.env.CLOUDFLARE_S3_ACCESS_KEY_ID;
  const secretAccessKey = process.env.CLOUDFLARE_S3_SECRET_ACCESS_KEY;
  if (!accessKeyId || !secretAccessKey) {
    throw new Error("CLOUDFLARE_S3_ACCESS_KEY_ID / CLOUDFLARE_S3_SECRET_ACCESS_KEY are not set");
  }

  const url = new URL(raw);
  const bucket = url.pathname.replace(/^\/+|\/+$/g, "");
  if (!bucket) throw new Error("CLOUDFLARE_S3_API must end with the bucket name");

  return {
    endpoint: url.origin,
    bucket,
    publicBase: publicBase.replace(/\/+$/, ""),
    credentials: { accessKeyId, secretAccessKey },
  };
}

const config = parseR2Config();

// A single client for the whole process, like the Prisma singleton.
export const s3 = new S3Client({
  region: "auto",
  endpoint: config.endpoint,
  forcePathStyle: true,
  credentials: config.credentials,
});

export const R2_BUCKET = config.bucket;

export function publicUrl(storageKey: string) {
  return `${config.publicBase}/${storageKey.replace(/^\/+/, "")}`;
}

export const IMMUTABLE_CACHE_CONTROL = "public, max-age=31536000, immutable";

export async function putObject({
  key,
  body,
  contentType,
  cacheControl = IMMUTABLE_CACHE_CONTROL,
}: {
  key: string;
  body: Uint8Array | Buffer;
  contentType: string;
  cacheControl?: string;
}) {
  await s3.send(
    new PutObjectCommand({
      Bucket: R2_BUCKET,
      Key: key,
      Body: body,
      ContentType: contentType,
      CacheControl: cacheControl,
    }),
  );
  return publicUrl(key);
}

export async function headObject(key: string) {
  try {
    return await s3.send(new HeadObjectCommand({ Bucket: R2_BUCKET, Key: key }));
  } catch {
    return null;
  }
}

// Video never travels through a Route Handler (Next caps request bodies at a
// few MB). The browser PUTs straight to R2 with this short-lived signature.
export async function presignPut({
  key,
  contentType,
  expiresIn = 300,
}: {
  key: string;
  contentType: string;
  expiresIn?: number;
}) {
  return getSignedUrl(
    s3,
    new PutObjectCommand({
      Bucket: R2_BUCKET,
      Key: key,
      ContentType: contentType,
      CacheControl: IMMUTABLE_CACHE_CONTROL,
    }),
    { expiresIn },
  );
}

// {kind}/{yyyy}/{mm}/{slug}-{hash}.{ext} — the content hash makes the key
// immutable, which is what lets us send an immutable Cache-Control header and
// keeps the migration script idempotent.
export function buildStorageKey({
  kind,
  basename,
  hash,
  ext,
  date = new Date(),
}: {
  kind: "image" | "video" | "avatar";
  basename: string;
  hash: string;
  ext: string;
  date?: Date;
}) {
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  const slug = basename
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "asset";
  return `${kind}/${yyyy}/${mm}/${slug}-${hash}.${ext.replace(/^\./, "")}`;
}

export function contentHash(buffer: Uint8Array | Buffer) {
  // Short, stable, collision-resistant enough for object keys.
  return createHash("sha256").update(buffer).digest("hex").slice(0, 8);
}
