/**
 * Seeds the structural content that survives a wipe: categories, static pages,
 * footer/social/share links, and reader-visible copy.
 *
 *   npm run seed:content
 *
 * Safe to re-run: categories, pages and strings are upserted by their natural
 * key, while link groups are rebuilt from `prisma/seed/links.json`. This script
 * never touches users, articles, topics or media.
 */
import "dotenv/config";
import { readFileSync } from "node:fs";
import path from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { markdownToPlainText } from "../src/lib/markdown/plain-text";
import { STRING_DEFAULTS, stringGroup, type StringKey } from "../src/lib/strings";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

type LinkPlacement = "FOOTER" | "SOCIAL" | "UTILITY" | "SHARE";

interface SeedCategory {
  slug: string;
  name: string;
  description: string;
  order: number;
}

interface SeedChildCategory extends SeedCategory {
  parentSlug: string;
}

interface SeedPage {
  slug: string;
  title: string;
  summary: string;
  content: string;
  status: "DRAFT" | "PUBLISHED";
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

function loadSeed<T>(file: string): T {
  const full = path.join(process.cwd(), "prisma", "seed", file);
  return JSON.parse(readFileSync(full, "utf8")) as T;
}

const { categories, children: childCategories } = loadSeed<{
  categories: SeedCategory[];
  children: SeedChildCategory[];
}>("categories.json");
const pages = loadSeed<SeedPage[]>("pages.json");
const linkGroups = loadSeed<SeedLinkGroup[]>("links.json");

async function seedContentStrings() {
  const entries = Object.entries(STRING_DEFAULTS);

  for (const [key, value] of entries) {
    await prisma.contentString.upsert({
      where: { key },
      update: { value, group: stringGroup(key as StringKey) },
      create: { key, value, group: stringGroup(key as StringKey) },
    });
  }

  return entries.length;
}

async function seedCategories() {
  const ids = new Map<string, string>();

  for (const category of categories) {
    const row = await prisma.category.upsert({
      where: { slug: category.slug },
      update: {
        name: category.name,
        description: category.description,
        order: category.order,
        parentId: null,
        isActive: true,
      },
      create: {
        slug: category.slug,
        name: category.name,
        description: category.description,
        order: category.order,
      },
    });
    ids.set(row.slug, row.id);
  }

  for (const child of childCategories) {
    const parentId = ids.get(child.parentSlug);
    if (!parentId) {
      throw new Error(`Parent category not found for "${child.slug}": ${child.parentSlug}`);
    }

    const row = await prisma.category.upsert({
      where: { slug: child.slug },
      update: {
        name: child.name,
        description: child.description,
        order: child.order,
        parentId,
        isActive: true,
      },
      create: {
        slug: child.slug,
        name: child.name,
        description: child.description,
        order: child.order,
        parentId,
      },
    });
    ids.set(row.slug, row.id);
  }

  return ids.size;
}

async function seedPages() {
  for (const page of pages) {
    const contentText = markdownToPlainText(page.content);
    const existing = await prisma.page.findUnique({
      where: { slug: page.slug },
      select: { id: true, publishedAt: true },
    });

    if (existing) {
      await prisma.page.update({
        where: { id: existing.id },
        data: {
          title: page.title,
          summary: page.summary,
          content: page.content,
          contentText,
          status: page.status,
          publishedAt:
            page.status === "PUBLISHED"
              ? (existing.publishedAt ?? new Date())
              : existing.publishedAt,
        },
      });
    } else {
      await prisma.page.create({
        data: {
          slug: page.slug,
          title: page.title,
          summary: page.summary,
          content: page.content,
          contentText,
          status: page.status,
          publishedAt: page.status === "PUBLISHED" ? new Date() : null,
        },
      });
    }
  }

  return pages.length;
}

async function seedLinks() {
  // There is no natural unique key on a link group, so the seed owns this
  // table: replace the whole set to keep re-runs deterministic.
  await prisma.linkItem.deleteMany();
  await prisma.linkGroup.deleteMany();

  for (const group of linkGroups) {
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

  return linkGroups.reduce((total, group) => total + group.items.length, 0);
}

async function main() {
  const stringCount = await seedContentStrings();
  const categoryCount = await seedCategories();
  const pageCount = await seedPages();
  const linkCount = await seedLinks();

  const [categoryTotal, childTotal, pageTotal, groupTotal, linkTotal, stringTotal] =
    await Promise.all([
      prisma.category.count(),
      prisma.category.count({ where: { parentId: { not: null } } }),
      prisma.page.count(),
      prisma.linkGroup.count(),
      prisma.linkItem.count(),
      prisma.contentString.count(),
    ]);

  console.log("Seed content selesai:", {
    stringDitulis: stringCount,
    kategoriDitulis: categoryCount,
    halamanDitulis: pageCount,
    tautanDitulis: linkCount,
  });
  console.log("Hitungan DB:", {
    kategori: categoryTotal,
    subkategori: childTotal,
    halaman: pageTotal,
    grupTautan: groupTotal,
    itemTautan: linkTotal,
    string: stringTotal,
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
