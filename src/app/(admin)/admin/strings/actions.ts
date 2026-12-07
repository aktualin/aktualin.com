"use server";

import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/dal";
import { STRING_DEFAULTS, stringGroup, type StringKey } from "@/lib/strings";
import { refreshSettings } from "@/lib/revalidate";

const valueSchema = z.string().max(2000);

export interface StringsFormState {
  error: string | null;
  saved: boolean;
}

export async function saveStringsAction(
  _previous: StringsFormState,
  formData: FormData,
): Promise<StringsFormState> {
  await requireRole("ADMIN");

  const entries = Object.keys(STRING_DEFAULTS).map((key) => {
    const raw = formData.get(key);
    return [key as StringKey, valueSchema.parse(typeof raw === "string" ? raw : "")] as const;
  });

  await prisma.$transaction(
    entries.map(([key, value]) =>
      prisma.contentString.upsert({
        where: { key },
        create: { key, value, group: stringGroup(key) },
        update: { value },
      }),
    ),
  );

  // Settings are read all over the site, so this is a read-your-own-writes
  // refresh: the editor sees the change on the next request, not on a timer.
  refreshSettings();

  return { error: null, saved: true };
}
