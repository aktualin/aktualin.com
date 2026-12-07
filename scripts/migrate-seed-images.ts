/**
 * One-off: copy the demo seed's remote placeholder photos into the real
 * object-storage bucket and record them in prisma/media-manifest.json.
 *
 *   tsx scripts/migrate-seed-images.ts --dry-run
 *   tsx scripts/migrate-seed-images.ts
 *
 * The manifest is committed. The seed imports it, so a fresh machine can
 * re-seed without touching Unsplash or the bucket. Re-running this script
 * uploads nothing: object keys are content-addressed and HEAD-checked first.
 */
import "dotenv/config";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import {
  AVATARS,
  IMAGES,
  VIDEOS,
  avatarUrl,
  imageAlt,
  imageHandle,
  imageUrl,
} from "../prisma/seed-images";
import {
  buildStorageKey,
  contentHash,
  headObject,
  publicUrl,
  putObject,
} from "../src/lib/storage";

interface ManifestEntry {
  handle: string;
  kind: "IMAGE" | "VIDEO";
  storageKey: string;
  url: string;
  mimeType: string;
  byteSize: number;
  width: number;
  height: number;
  alt: string;
  caption?: string;
  credit?: string;
  posterUrl?: string;
  durationMs?: number;
}

const MANIFEST_PATH = path.join(process.cwd(), "prisma", "media-manifest.json");
const dryRun = process.argv.includes("--dry-run");

async function fetchBuffer(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} ${response.statusText} for ${url}`);
  return Buffer.from(await response.arrayBuffer());
}

async function uploadImage({
  sourceUrl,
  handle,
  alt,
  kind,
  maxWidth,
}: {
  sourceUrl: string;
  handle: string;
  alt: string;
  kind: "image" | "avatar";
  maxWidth: number;
}): Promise<ManifestEntry> {
  const original = await fetchBuffer(sourceUrl);
  const encoded = await sharp(original)
    .rotate()
    .resize({ width: maxWidth, withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer();
  const meta = await sharp(encoded).metadata();
  const hash = contentHash(encoded);
  const storageKey = buildStorageKey({
    kind: kind === "avatar" ? "avatar" : "image",
    basename: handle,
    hash,
    ext: "webp",
  });
  const url = publicUrl(storageKey);

  const existing = dryRun ? null : await headObject(storageKey);
  if (!existing && !dryRun) {
    await putObject({ key: storageKey, body: encoded, contentType: "image/webp" });
  }

  console.log(
    `${dryRun ? "[dry-run] " : existing ? "[exists]  " : "[upload]  "}${storageKey} (${meta.width}x${meta.height}, ${(encoded.byteLength / 1024).toFixed(0)} kB)`,
  );

  return {
    handle,
    kind: "IMAGE",
    storageKey,
    url,
    mimeType: "image/webp",
    byteSize: encoded.byteLength,
    width: meta.width ?? 0,
    height: meta.height ?? 0,
    alt,
  };
}

async function main() {
  const entries: ManifestEntry[] = [];

  for (let index = 0; index < IMAGES.length; index += 1) {
    entries.push(
      await uploadImage({
        sourceUrl: imageUrl(index, 1600),
        handle: imageHandle(index),
        alt: imageAlt(index),
        kind: "image",
        maxWidth: 1600,
      }),
    );
  }

  // Topic heroes reuse the photo already uploaded above; TOPIC_HEROES maps a
  // topic slug to an IMAGES index, and the seed resolves it to that same
  // MediaAsset. Uploading a second copy would only duplicate the object.

  for (const avatar of AVATARS) {
    entries.push(
      await uploadImage({
        sourceUrl: avatarUrl(avatar.pravatarId),
        handle: avatar.handle,
        alt: avatar.alt,
        kind: "avatar",
        maxWidth: 320,
      }),
    );
  }

  for (const video of VIDEOS) {
    const body = await readFile(path.join(process.cwd(), "prisma", "media", video.file));
    const hash = contentHash(body);
    const storageKey = buildStorageKey({
      kind: "video",
      basename: video.handle,
      hash,
      ext: "mp4",
    });
    const poster = entries.find((entry) => entry.handle === imageHandle(video.posterImageIndex));
    if (!poster) throw new Error(`missing poster image for ${video.handle}`);

    const existing = dryRun ? null : await headObject(storageKey);
    if (!existing && !dryRun) {
      await putObject({ key: storageKey, body, contentType: "video/mp4" });
    }

    console.log(
      `${dryRun ? "[dry-run] " : existing ? "[exists]  " : "[upload]  "}${storageKey} (${(body.byteLength / 1024).toFixed(0)} kB)`,
    );

    entries.push({
      handle: video.handle,
      kind: "VIDEO",
      storageKey,
      url: publicUrl(storageKey),
      mimeType: "video/mp4",
      byteSize: body.byteLength,
      width: video.width,
      height: video.height,
      alt: video.alt,
      caption: video.caption,
      credit: video.credit,
      posterUrl: poster.url,
      durationMs: video.durationMs,
    });
  }

  if (dryRun) {
    console.log(`\n[dry-run] ${entries.length} manifest entries, nothing written.`);
    return;
  }

  await writeFile(MANIFEST_PATH, `${JSON.stringify(entries, null, 2)}\n`, "utf8");
  console.log(`\nWrote ${entries.length} entries to ${path.relative(process.cwd(), MANIFEST_PATH)}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
