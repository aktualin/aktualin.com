import "dotenv/config";
import { Client } from "pg";
import {
  DeleteObjectsCommand,
  ListObjectsV2Command,
  S3Client,
} from "@aws-sdk/client-s3";

// Fase 1: hapus seluruh konten editorial (tanpa backup — keputusan user).
// Jalankan: npx tsx scripts/reset-editorial.ts --yes
//
// Yang dihapus: artikel + relasinya, riset + pembelian, kategori, topik,
// halaman, link, media (baris + file bucket), dan string situs.
// Yang dipertahankan: User/auth, Subscription, skema, extension, bucket.

if (!process.argv.includes("--yes")) {
  console.error("Refusing to run without --yes. This deletes all editorial content.");
  process.exit(1);
}

const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
if (!connectionString) throw new Error("DIRECT_URL / DATABASE_URL is not set");

function s3Client() {
  const endpoint = process.env.SUPABASE_S3_ENDPOINT;
  const accessKeyId = process.env.SUPABASE_S3_ACCESS_KEY_ID;
  const secretAccessKey = process.env.SUPABASE_S3_SECRET_ACCESS_KEY;
  const bucket = process.env.SUPABASE_S3_BUCKET;
  if (!endpoint || !accessKeyId || !secretAccessKey || !bucket) {
    throw new Error("SUPABASE_S3_* is not fully configured");
  }
  const url = new URL(endpoint);
  return {
    bucket,
    client: new S3Client({
      region: process.env.SUPABASE_S3_REGION ?? "auto",
      endpoint: `${url.origin}/storage/v1/s3`,
      forcePathStyle: true,
      credentials: { accessKeyId, secretAccessKey },
    }),
  };
}

const TABLES = [
  "SearchIndexJob",
  "SearchChunk",
  "ArticlePublishLog",
  "ArticleRevision",
  "ArticleMedia",
  "_ArticleTopics",
  "Article",
  "ResearchPurchase",
  "Research",
  "Topic",
  "Category",
  "Page",
  "LinkItem",
  "LinkGroup",
  "MediaAsset",
  "ContentString",
] as const;

async function counts(client: Client) {
  const out: Record<string, number> = {};
  for (const table of TABLES) {
    try {
      const res = await client.query(`select count(*)::int n from "${table}"`);
      out[table] = res.rows[0].n;
    } catch {
      out[table] = -1;
    }
  }
  return out;
}

async function emptyBucket() {
  const { client, bucket } = s3Client();
  let deleted = 0;
  let token: string | undefined;

  do {
    const list = await client.send(
      new ListObjectsV2Command({ Bucket: bucket, ContinuationToken: token }),
    );
    const keys = (list.Contents ?? []).map((o) => ({ Key: o.Key! })).filter((o) => o.Key);
    if (keys.length > 0) {
      await client.send(
        new DeleteObjectsCommand({
          Bucket: bucket,
          Delete: { Objects: keys, Quiet: true },
        }),
      );
      deleted += keys.length;
    }
    token = list.IsTruncated ? list.NextContinuationToken : undefined;
  } while (token);

  return deleted;
}

async function main() {
  const client = new Client({ connectionString });
  await client.connect();

  console.log("== BEFORE ==");
  const before = await counts(client);
  console.table(before);

  const files = await emptyBucket();
  console.log(`Storage objects deleted: ${files}`);

  await client.query("begin");
  try {
    for (const table of TABLES) {
      await client.query(`delete from "${table}"`);
      console.log(`deleted ${table}`);
    }
    await client.query("commit");
    console.log("DB transaction committed.");
  } catch (error) {
    await client.query("rollback");
    throw error;
  }

  console.log("== AFTER ==");
  const after = await counts(client);
  console.table(after);

  const users = await client.query('select count(*)::int n from "User"');
  console.log(`User rows kept: ${users.rows[0].n}`);

  const leftovers = Object.entries(after).filter(([, n]) => n !== 0);
  await client.end();

  if (leftovers.length > 0) {
    console.error("FAILED: some tables are not empty", leftovers);
    process.exit(1);
  }
  console.log("OK: all editorial tables are empty.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
