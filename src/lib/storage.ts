import {
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createHash } from "node:crypto";

// Object storage speaks the S3 API. Supabase Storage is the current backend;
// Cloudflare R2 is kept as a fallback so an older deployment can still boot
// while the environment variables are being migrated.
//
// Supabase: https://<project-ref>.storage.supabase.co/storage/v1/s3
// R2:       https://<account>.r2.cloudflarestorage.com/<bucket>

function parseStorageConfig() {
  const supabaseEndpoint = process.env.SUPABASE_S3_ENDPOINT;
  const r2Endpoint = process.env.CLOUDFLARE_S3_API;
  const raw = supabaseEndpoint ?? r2Endpoint;
  if (!raw) throw new Error("SUPABASE_S3_ENDPOINT (or CLOUDFLARE_S3_API) is not set");

  const accessKeyId =
    process.env.SUPABASE_S3_ACCESS_KEY_ID ?? process.env.CLOUDFLARE_S3_ACCESS_KEY_ID;
  const secretAccessKey =
    process.env.SUPABASE_S3_SECRET_ACCESS_KEY ?? process.env.CLOUDFLARE_S3_SECRET_ACCESS_KEY;
  if (!accessKeyId || !secretAccessKey) {
    throw new Error("Object storage access key / secret key are not set");
  }

  const url = new URL(raw);
  const bucket = supabaseEndpoint
    ? process.env.SUPABASE_S3_BUCKET
    : url.pathname.replace(/^\/+|\/+$/g, "");
  if (!bucket) throw new Error("Object storage bucket is not configured");

  // Supabase public objects live under /storage/v1/object/public/<bucket>.
  // R2 uses the bucket's custom domain.
  const publicBase = supabaseEndpoint
    ? `${url.origin}/storage/v1/object/public/${bucket}`
    : process.env.CLOUDFLARE_S3_CUSTOM_DOMAIN;
  if (!publicBase) throw new Error("CLOUDFLARE_S3_CUSTOM_DOMAIN is not set");

  return {
    endpoint: url.origin + (supabaseEndpoint ? "/storage/v1/s3" : ""),
    region: supabaseEndpoint
      ? (process.env.SUPABASE_S3_REGION ?? "auto")
      : "auto",
    bucket,
    publicBase: publicBase.replace(/\/+$/, ""),
    credentials: { accessKeyId, secretAccessKey },
  };
}

const config = parseStorageConfig();

// A single client for the whole process, like the Prisma singleton.
export const s3 = new S3Client({
  region: config.region,
  endpoint: config.endpoint,
  forcePathStyle: true,
  credentials: config.credentials,
});

export const STORAGE_BUCKET = config.bucket;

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
      Bucket: STORAGE_BUCKET,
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
    return await s3.send(new HeadObjectCommand({ Bucket: STORAGE_BUCKET, Key: key }));
  } catch {
    return null;
  }
}

// Video never travels through a Route Handler (Next caps request bodies at a
// few MB). The browser PUTs straight to the bucket with this short-lived
// signature.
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
      Bucket: STORAGE_BUCKET,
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
