"use server";

import { z } from "zod";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";
import { requireRole } from "@/lib/auth/dal";
import { sendCampaign, sendTestCampaign } from "@/lib/newsletter/send";
import { mailFailureMessage } from "@/lib/mail";

export interface CampaignFormState {
  status: "idle" | "success" | "error";
  message: string;
}

const campaignSchema = z.object({
  subject: z.string().trim().min(1, "Subjek wajib diisi.").max(200),
  previewText: z.string().trim().max(300).optional(),
  contentHtml: z.string().trim().min(1, "Isi pesan masih kosong."),
  contentText: z.string().default(""),
  contentJson: z.string().optional(),
  mode: z.enum(["test", "all"]),
});

function parseJson(value: string | undefined): unknown {
  if (!value) return undefined;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" ? parsed : undefined;
  } catch {
    return undefined;
  }
}

export async function sendCampaignAction(
  _previous: CampaignFormState,
  formData: FormData,
): Promise<CampaignFormState> {
  const user = await requireRole("ADMIN");

  const parsed = campaignSchema.safeParse({
    subject: formData.get("subject") ?? "",
    previewText: formData.get("previewText") ?? "",
    contentHtml: formData.get("contentHtml") ?? "",
    contentText: formData.get("contentText") ?? "",
    contentJson: formData.get("contentJson") ?? undefined,
    mode: formData.get("mode") ?? "test",
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Data kampanye tidak valid.",
    };
  }

  const { subject, previewText, contentHtml, contentText, contentJson, mode } =
    parsed.data;

  if (mode === "test") {
    try {
      await sendTestCampaign({
        to: user.email,
        subject,
        html: contentHtml,
        text: contentText,
        previewText,
      });
      return {
        status: "success",
        message: `Email uji terkirim ke ${user.email}.`,
      };
    } catch (error) {
      return {
        status: "error",
        message: `Email uji gagal: ${mailFailureMessage(error)}`,
      };
    }
  }

  const campaign = await prisma.newsletterCampaign.create({
    data: {
      subject,
      previewText: previewText || null,
      contentHtml,
      contentText,
      contentJson: parseJson(contentJson) as Prisma.InputJsonValue | undefined,
      status: "QUEUED",
      sentById: user.id,
    },
    select: { id: true },
  });

  try {
    const result = await sendCampaign(campaign.id);
    if (result.total === 0) {
      return {
        status: "success",
        message: "Belum ada pelanggan aktif — kampanye tercatat tanpa penerima.",
      };
    }
    const failedNote =
      result.failed > 0 ? `, ${result.failed} gagal (lihat riwayat)` : "";
    return {
      status: result.status === "FAILED" ? "error" : "success",
      message: `Kampanye terkirim ke ${result.sent} dari ${result.total} pelanggan${failedNote}.`,
    };
  } catch (error) {
    await prisma.newsletterCampaign.update({
      where: { id: campaign.id },
      data: { status: "FAILED" },
    });
    return {
      status: "error",
      message: `Kampanye gagal: ${mailFailureMessage(error)}`,
    };
  }
}
