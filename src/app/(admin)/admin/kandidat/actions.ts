"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/dal";
import { prisma } from "@/lib/prisma";
import { BudgetExhaustedError } from "@/lib/ai/client";
import { generateDraftForCandidate } from "@/lib/news/generate-draft";

export interface KandidatActionResult {
  ok: boolean;
  message: string;
  slug?: string;
}

async function distinctOutlets(candidateId: string): Promise<number> {
  const sources = await prisma.candidateSource.findMany({
    where: { candidateId },
    select: { outletName: true },
  });
  return new Set(sources.map((s) => s.outletName.toLowerCase())).size;
}

export async function verifyCandidateAction(id: string): Promise<KandidatActionResult> {
  await requireRole("ADMIN");
  const outlets = await distinctOutlets(id);
  await prisma.newsCandidate.update({
    where: { id },
    data: {
      status: "VERIFIED",
      verification: outlets >= 2 ? "CROSS_CHECKED" : outlets === 1 ? "SINGLE_SOURCE" : "UNVERIFIED",
    },
  });
  revalidatePath("/admin/kandidat");
  return {
    ok: true,
    message:
      outlets >= 2
        ? `Terverifikasi silang (${outlets} media independen).`
        : `Ditandai terverifikasi dengan ${outlets} sumber — belum memenuhi syarat 2 sumber untuk draft AI otomatis.`,
  };
}

export async function rejectCandidateAction(id: string): Promise<KandidatActionResult> {
  await requireRole("ADMIN");
  await prisma.newsCandidate.update({ where: { id }, data: { status: "REJECTED" } });
  revalidatePath("/admin/kandidat");
  return { ok: true, message: "Kandidat ditolak dan tidak akan dibuatkan draft." };
}

export async function restoreCandidateAction(id: string): Promise<KandidatActionResult> {
  await requireRole("ADMIN");
  await prisma.newsCandidate.update({ where: { id }, data: { status: "NEW" } });
  revalidatePath("/admin/kandidat");
  return { ok: true, message: "Kandidat dikembalikan ke antrean baru." };
}

async function runDraft(
  id: string,
  authorId: string,
  allowSingleSource: boolean,
): Promise<KandidatActionResult> {
  const label = allowSingleSource ? " (override 1 sumber → NEEDS_REVIEW)" : "";
  try {
    const result = await generateDraftForCandidate({
      candidateId: id,
      authorId,
      allowSingleSource,
    });
    revalidatePath("/admin/kandidat");
    return {
      ok: true,
      message: `Draft "${result.title}" dibuat${label}.`,
      slug: result.slug,
    };
  } catch (error) {
    if (error instanceof BudgetExhaustedError) {
      revalidatePath("/admin/kandidat");
      return {
        ok: false,
        message: `Budget provider habis: ${error.message} Isi ulang atau ganti key/model/budget di /admin/ai.`,
      };
    }
    revalidatePath("/admin/kandidat");
    return {
      ok: false,
      message: error instanceof Error ? error.message : "Pembuatan draft gagal.",
    };
  }
}

export async function createDraftAction(id: string): Promise<KandidatActionResult> {
  const user = await requireRole("ADMIN");
  return runDraft(id, user.id, false);
}

export async function createDraftOverrideAction(id: string): Promise<KandidatActionResult> {
  const user = await requireRole("ADMIN");
  return runDraft(id, user.id, true);
}

