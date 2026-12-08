import "dotenv/config";
import { readFileSync } from "node:fs";
import path from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { createClient } from "@supabase/supabase-js";
import { PrismaClient } from "../src/generated/prisma/client";
import { markdownToPlainText } from "../src/lib/markdown/plain-text";
import { STRING_DEFAULTS, stringGroup } from "../src/lib/strings";
import {
  AVATARS,
  CREDITS,
  TOPIC_HEROES,
  imageAlt,
  imageHandle,
} from "./seed-images";

// Sample newsroom data. Every person quoted here is fictional and the stories
// are placeholders for layout work, not reports about real events.
//
// The data itself lives in prisma/seed/*.json (users, categories, topics,
// links, articles) so it can be edited without touching this orchestrator.
// Content strings stay in src/lib/strings.ts — the app's single source of
// truth — and are seeded from there, not duplicated here.

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

// Seeding is destructive and creates the demo accounts in Supabase Auth too, so
// they can actually sign in. This password is for local/demo data only.
const SEED_PASSWORD = process.env.SEED_USER_PASSWORD ?? "aktualin-dev-2026";

function supabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not set");
  }
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

// ---------------------------------------------------------------------------
// Seed data (prisma/seed/*.json)
// ---------------------------------------------------------------------------

type UserRole = "ADMIN" | "WRITER" | "REVIEWER" | "CUSTOMER";
type LinkPlacement = "FOOTER" | "SOCIAL" | "UTILITY" | "SHARE";

interface SeedUser {
  email: string;
  name: string;
  title: string | null;
  bio: string | null;
  avatarUrl: string;
  role: UserRole;
}

interface SeedCategory {
  slug: string;
  name: string;
  description: string;
  order: number;
}

interface SeedChildCategory extends SeedCategory {
  parentSlug: string;
}

interface SeedTopic {
  slug: string;
  name: string;
  tagline: string;
  description: string;
  accentColor: string;
  isFeatured: boolean;
  order: number;
}

interface SeedLinkItem {
  label: string;
  href: string;
  icon?: string;
  isExternal?: boolean;
}

interface SeedLinkGroup {
  placement: LinkPlacement;
  heading: string | null;
  order: number;
  items: SeedLinkItem[];
}

interface SeedArticle {
  slug: string;
  title: string;
  kicker?: string;
  summary: string;
  body: string[];
  quote?: { text: string; attribution: string };
  list?: { heading: string; items: string[] };
  // Body embeds exercise the Markdown directive paths in the renderer.
  embed?:
    | { type: "youtube"; id: string; title: string }
    | { type: "video"; handle: string };
  categorySlug: string;
  authorEmail: string;
  topicSlugs: string[];
  isBreaking?: boolean;
  isFeatured?: boolean;
  isLive?: boolean;
  views: number;
  readMinutes: number;
  hoursAgo: number;
  coverIndex: number;
  galleryIndexes: number[];
}

function loadSeed<T>(file: string): T {
  const full = path.join(process.cwd(), "prisma", "seed", file);
  return JSON.parse(readFileSync(full, "utf8")) as T;
}

const users = loadSeed<SeedUser[]>("users.json");
const { categories, children: childCategories } = loadSeed<{
  categories: SeedCategory[];
  children: SeedChildCategory[];
}>("categories.json");
const topics = loadSeed<SeedTopic[]>("topics.json");
const LINK_GROUPS = loadSeed<SeedLinkGroup[]>("links.json");
const articles = loadSeed<SeedArticle[]>("articles.json");

// Written by scripts/migrate-seed-images-to-r2.ts and committed, so re-seeding
// never re-downloads anything or touches the bucket.
interface MediaManifestEntry {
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

const MANIFEST = JSON.parse(
  readFileSync(path.join(process.cwd(), "prisma", "media-manifest.json"), "utf8"),
) as MediaManifestEntry[];

// Only the demo accounts this seed owns are removed from Supabase Auth; any
// other identity (e.g. a real admin bootstrapped separately) is left intact so
// re-seeding content never locks anyone out.
async function deleteDemoAuthUsers(emails: Set<string>) {
  const supabase = supabaseAdmin();
  for (let page = 1; ; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    if (data.users.length === 0) break;
    for (const user of data.users) {
      if (user.email && emails.has(user.email)) {
        await supabase.auth.admin.deleteUser(user.id).catch(() => null);
      }
    }
    if (data.users.length < 200) break;
  }
}

function hoursAgo(hours: number) {
  return new Date(Date.now() - hours * 60 * 60 * 1000);
}

// Turn the structured sample body into the Markdown an editor would write:
// paragraphs, a pull-quote, a list, and gallery images interleaved the same way
// the old block seed did.
function buildContent(article: SeedArticle): string {
  const parts: string[] = [];

  article.body.forEach((paragraph, index) => {
    parts.push(paragraph);

    if (index === 1 && article.galleryIndexes[0] !== undefined) {
      parts.push(`::media{handle="${imageHandle(article.galleryIndexes[0])}"}`);
    }

    if (index === 2 && article.quote) {
      parts.push(`> ${article.quote.text}\n>\n> — ${article.quote.attribution}`);
    }

    if (index === 2 && article.list) {
      const items = article.list.items.map((item) => `- ${item}`).join("\n");
      parts.push(`## ${article.list.heading}\n\n${items}`);
    }
  });

  if (article.galleryIndexes[1] !== undefined) {
    parts.push(`::media{handle="${imageHandle(article.galleryIndexes[1])}"}`);
  }

  if (article.embed) {
    parts.push(
      article.embed.type === "youtube"
        ? `::youtube{id="${article.embed.id}" title="${article.embed.title}"}`
        : `::media{handle="${article.embed.handle}"}`,
    );
  }

  return parts.join("\n\n");
}

async function main() {
  const demoEmails = new Set(users.map((user) => user.email));

  console.log("Membersihkan data lama...");
  await deleteDemoAuthUsers(demoEmails);
  await prisma.articleMedia.deleteMany();
  await prisma.article.deleteMany();
  await prisma.topic.deleteMany();
  await prisma.category.deleteMany();
  // Only the demo accounts are removed; other users (e.g. a real admin) stay.
  await prisma.user.deleteMany({ where: { email: { in: [...demoEmails] } } });
  await prisma.mediaAsset.deleteMany();
  await prisma.linkItem.deleteMany();
  await prisma.linkGroup.deleteMany();
  await prisma.contentString.deleteMany();

  console.log("Menulis string konten dan tautan...");
  await prisma.contentString.createMany({
    data: Object.entries(STRING_DEFAULTS).map(([key, value]) => ({
      key,
      value,
      group: stringGroup(key as keyof typeof STRING_DEFAULTS),
    })),
  });

  for (const group of LINK_GROUPS) {
    const { items, ...data } = group;
    await prisma.linkGroup.create({
      data: {
        ...data,
        items: {
          create: items.map((item, index) => ({ ...item, order: index + 1 })),
        },
      },
    });
  }

  console.log(`Menulis ${MANIFEST.length} aset media...`);
  const mediaRecords = new Map<string, string>();
  for (const entry of MANIFEST) {
    const created = await prisma.mediaAsset.create({
      data: {
        handle: entry.handle,
        kind: entry.kind,
        url: entry.url,
        storageKey: entry.storageKey,
        mimeType: entry.mimeType,
        byteSize: entry.byteSize,
        alt: entry.alt,
        caption: entry.caption ?? null,
        credit: entry.credit ?? null,
        width: entry.width,
        height: entry.height,
        posterUrl: entry.posterUrl ?? null,
        durationMs: entry.durationMs ?? null,
      },
    });
    mediaRecords.set(created.handle, created.id);
  }

  function mediaId(handle: string) {
    const id = mediaRecords.get(handle);
    if (!id) throw new Error(`Media handle not in manifest: ${handle}`);
    return id;
  }

  console.log("Menulis pengguna, kategori, dan topik...");
  const supabase = supabaseAdmin();
  const userRecords = new Map<string, string>();
  for (const user of users) {
    const { avatarUrl: _avatarUrl, ...data } = user;
    const avatar = AVATARS.find((entry) => entry.email === user.email);

    // Identity lives in Supabase Auth; the row below is metadata keyed by it.
    const { data: authData, error } = await supabase.auth.admin.createUser({
      email: user.email,
      password: SEED_PASSWORD,
      email_confirm: true,
      user_metadata: { name: user.name },
    });
    if (error) throw new Error(`createUser ${user.email}: ${error.message}`);

    const created = await prisma.user.create({
      data: {
        ...data,
        id: authData.user.id,
        avatarId: avatar ? mediaId(avatar.handle) : null,
      },
    });
    userRecords.set(created.email, created.id);
  }

  const categoryRecords = new Map<string, string>();
  for (const category of categories) {
    const created = await prisma.category.create({ data: category });
    categoryRecords.set(created.slug, created.id);
  }
  for (const child of childCategories) {
    const { parentSlug, ...data } = child;
    const created = await prisma.category.create({
      data: { ...data, parentId: categoryRecords.get(parentSlug)! },
    });
    categoryRecords.set(created.slug, created.id);
  }

  const topicRecords = new Map<string, string>();
  for (const topic of topics) {
    // The hero image is not stored on the seed object; TOPIC_HEROES maps the
    // topic slug to the photo asset that was uploaded to R2.
    const hero = TOPIC_HEROES.find((entry) => entry.slug === topic.slug);
    const created = await prisma.topic.create({
      data: {
        ...topic,
        heroImageId: hero ? mediaId(imageHandle(hero.imageIndex)) : null,
      },
    });
    topicRecords.set(created.slug, created.id);
  }

  console.log(`Menulis ${articles.length} artikel beserta media dan Markdown-nya...`);
  const reviewerIds = [userRecords.get("fajar@aktualin.com")!, userRecords.get("sinta@aktualin.com")!];

  for (const [index, article] of articles.entries()) {
    const content = buildContent(article);

    await prisma.article.create({
      data: {
        slug: article.slug,
        title: article.title,
        kicker: article.kicker,
        summary: article.summary,
        content,
        contentText: markdownToPlainText(content),
        status: "PUBLISHED",
        isBreaking: article.isBreaking ?? false,
        isFeatured: article.isFeatured ?? false,
        isLive: article.isLive ?? false,
        readMinutes: article.readMinutes,
        views: article.views,
        publishedAt: hoursAgo(article.hoursAgo),
        categoryId: categoryRecords.get(article.categorySlug)!,
        authorId: userRecords.get(article.authorEmail)!,
        reviewerId: reviewerIds[index % reviewerIds.length],
        coverId: mediaId(imageHandle(article.coverIndex)),
        topics: {
          connect: article.topicSlugs.map((slug) => ({ id: topicRecords.get(slug)! })),
        },
        media: {
          create: article.galleryIndexes.map((galleryIndex, position) => ({
            role: "GALLERY" as const,
            sortOrder: position + 1,
            caption: `${imageAlt(galleryIndex)} — dokumentasi pendukung laporan ini.`,
            credit: CREDITS[(index + position + 1) % CREDITS.length],
            mediaId: mediaId(imageHandle(galleryIndex)),
          })),
        },
      },
    });
  }

  const counts = {
    pengguna: await prisma.user.count(),
    kategori: await prisma.category.count(),
    topik: await prisma.topic.count(),
    artikel: await prisma.article.count(),
    media: await prisma.mediaAsset.count(),
    galeri: await prisma.articleMedia.count(),
    string: await prisma.contentString.count(),
    tautan: await prisma.linkItem.count(),
  };
  console.log("Seed selesai:", counts);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
