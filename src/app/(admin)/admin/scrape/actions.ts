"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/dal";
import { runDailyScrape } from "@/lib/scraper/daily";

const schema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2, "Nama minimal 2 karakter."),
  kind: z.enum(["PAGE", "SERPAPI"]),
  target: z.string().trim().min(3, "Target wajib diisi."),
  categorySlug: z.string().trim().min(1),
  linkSelector: z.string().trim().optional(),
  contentSelector: z.string().trim().optional(),
  maxItems: z.coerce.number().int().min(1).max(20).default(5),
  allowFullText: z.coerce.boolean().optional(),
  isActive: z.coerce.boolean().optional(),
});

export interface ScrapeFormState { error: string | null; ok?: boolean; message?: string }

export async function saveScrapeSourceAction(_prev: ScrapeFormState, formData: FormData): Promise<ScrapeFormState> {
  await requireRole("ADMIN");
  const parsed = schema.safeParse({
    id: formData.get("id") || undefined,
    name: formData.get("name"),
    kind: formData.get("kind"),
    target: formData.get("target"),
    categorySlug: formData.get("categorySlug") || "viral",
    linkSelector: formData.get("linkSelector") || undefined,
    contentSelector: formData.get("contentSelector") || undefined,
    maxItems: formData.get("maxItems") || 5,
    allowFullText: formData.get("allowFullText") === "on",
    isActive: formData.get("isActive") === "on",
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Data tidak valid." };
  const d = parsed.data;
  const data = {
    name: d.name,
    kind: d.kind,
    target: d.target,
    categorySlug: d.categorySlug,
    linkSelector: d.linkSelector || null,
    contentSelector: d.contentSelector || null,
    maxItems: d.maxItems,
    allowFullText: d.kind === "PAGE" ? Boolean(d.allowFullText) : false,
    isActive: Boolean(d.isActive),
  };
  if (d.id) await prisma.scrapeSource.update({ where: { id: d.id }, data });
  else await prisma.scrapeSource.create({ data: { ...data, isActive: d.isActive ?? true } });
  revalidatePath("/admin/scrape");
  return { error: null, ok: true, message: "Sumber disimpan." };
}

export async function deleteScrapeSourceAction(formData: FormData) {
  await requireRole("ADMIN");
  const id = String(formData.get("id") || "");
  if (!id) return;
  await prisma.scrapeSource.delete({ where: { id } }).catch(() => null);
  revalidatePath("/admin/scrape");
}

export async function toggleScrapeSourceAction(formData: FormData) {
  await requireRole("ADMIN");
  const id = String(formData.get("id") || "");
  if (!id) return;
  const row = await prisma.scrapeSource.findUnique({ where: { id }, select: { isActive: true } });
  if (!row) return;
  await prisma.scrapeSource.update({ where: { id }, data: { isActive: !row.isActive } });
  revalidatePath("/admin/scrape");
}

export async function runScrapeNowAction(formData: FormData): Promise<ScrapeFormState> {
  await requireRole("ADMIN");
  const sourceId = String(formData.get("sourceId") || "") || undefined;
  const dryRun = formData.get("dryRun") === "1";
  try {
    const report = await runDailyScrape({ sourceId, dryRun, maxSources: sourceId ? 1 : 10, cronRunId: `manual-${Date.now()}` });
    revalidatePath("/admin/scrape");
    const headline = dryRun ? `Dry-run selesai: akan tayang ${report.wouldPublish}` : `Selesai: tayang ${report.published}`;
    return { error: null, ok: true, message: `${headline}, skip ${report.skipped}, gagal ${report.failed}.` };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Gagal menjalankan scrape." };
  }
}

export async function seedDefaultSourcesAction(): Promise<ScrapeFormState> {
  await requireRole("ADMIN");
  const defaults = [
    { name: "SerpAPI - Berita viral hari ini (ID)", kind: "SERPAPI" as const, target: "berita viral hari ini Indonesia", categorySlug: "viral", maxItems: 10 },
    { name: "SerpAPI - Berita terpopuler Indonesia", kind: "SERPAPI" as const, target: "berita terpopuler Indonesia hari ini", categorySlug: "viral", maxItems: 10 },
    { name: "SerpAPI - Trending nasional", kind: "SERPAPI" as const, target: "berita trending nasional Indonesia hari ini", categorySlug: "nasional", maxItems: 5 },
    { name: "SerpAPI - Trending teknologi", kind: "SERPAPI" as const, target: "berita teknologi trending Indonesia hari ini", categorySlug: "teknologi", maxItems: 5 },
    { name: "SerpAPI - Trending ekonomi", kind: "SERPAPI" as const, target: "berita ekonomi populer Indonesia hari ini", categorySlug: "ekonomi", maxItems: 5 },
  ];
  let created = 0;
  for (const d of defaults) {
    const exists = await prisma.scrapeSource.findFirst({ where: { kind: d.kind, target: d.target } });
    if (exists) continue;
    await prisma.scrapeSource.create({ data: { ...d, allowFullText: false, isActive: true } });
    created += 1;
  }
  revalidatePath("/admin/scrape");
  return { error: null, ok: true, message: created ? `${created} sumber contoh ditambahkan.` : "Sumber contoh sudah ada." };
}
