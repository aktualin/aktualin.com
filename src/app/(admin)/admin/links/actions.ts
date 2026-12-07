"use server";

import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/dal";
import { refreshSettings } from "@/lib/revalidate";
import type { LinkPlacement } from "@/generated/prisma/enums";

// Editing a whole placement at once is simpler than per-row CRUD and matches
// how the footer is actually maintained: someone rewrites a column, saves,
// moves on. The action replaces every group in a placement inside one
// transaction, so a half-applied reorder can never leave a weird footer.

const itemSchema = z.object({
  label: z.string().trim().min(1, "Setiap tautan butuh label.").max(120),
  href: z.string().trim().min(1, "Setiap tautan butuh tujuan.").max(1000),
  icon: z.string().trim().max(40).optional(),
  isExternal: z.boolean(),
  isActive: z.boolean(),
});

const groupSchema = z.object({
  heading: z.string().trim().max(120).optional(),
  isActive: z.boolean(),
  items: z.array(itemSchema).max(100),
});

const payloadSchema = z.object({
  FOOTER: z.array(groupSchema),
  SOCIAL: z.array(groupSchema),
  UTILITY: z.array(groupSchema),
  SHARE: z.array(groupSchema),
});

export interface LinkItemDraft {
  label: string;
  href: string;
  icon: string;
  isExternal: boolean;
  isActive: boolean;
}

export interface LinkGroupDraft {
  heading: string;
  isActive: boolean;
  items: LinkItemDraft[];
}

export type LinksDraft = Record<LinkPlacement, LinkGroupDraft[]>;

export interface LinksFormState {
  error: string | null;
  saved: boolean;
}

const PLACEMENTS: LinkPlacement[] = ["FOOTER", "SOCIAL", "UTILITY", "SHARE"];

export async function saveLinksAction(
  _previous: LinksFormState,
  formData: FormData,
): Promise<LinksFormState> {
  await requireRole("ADMIN");

  let payload: z.infer<typeof payloadSchema>;
  try {
    payload = payloadSchema.parse(JSON.parse(String(formData.get("payload") ?? "{}")));
  } catch {
    return { error: "Data tautan tidak valid. Periksa kembali label dan tujuan.", saved: false };
  }

  await prisma.$transaction(async (tx) => {
    for (const placement of PLACEMENTS) {
      await tx.linkGroup.deleteMany({ where: { placement } });

      let groupOrder = 1;
      for (const group of payload[placement]) {
        // A group with no items would render nothing but still occupy a row;
        // drop it instead of letting dead groups accumulate.
        if (group.items.length === 0) continue;

        await tx.linkGroup.create({
          data: {
            placement,
            // Only footer columns carry a heading; SOCIAL/UTILITY/SHARE take
            // their heading from a ContentString.
            heading: placement === "FOOTER" ? group.heading || null : null,
            order: groupOrder,
            isActive: group.isActive,
            items: {
              create: group.items.map((item, index) => ({
                label: item.label,
                href: item.href,
                icon: item.icon || null,
                isExternal: item.isExternal,
                isActive: item.isActive,
                order: index + 1,
              })),
            },
          },
        });
        groupOrder += 1;
      }
    }
  });

  // Read-your-own-writes: the editor should see the new footer on the next
  // request, not after a cache window.
  refreshSettings();

  return { error: null, saved: true };
}
