import { cacheLife, cacheTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { tags } from "@/lib/revalidate";
import { STRING_DEFAULTS, type StringKey, type Strings } from "@/lib/strings";

// Reads for the settings layer. Call `getStrings()` from a server component
// directly; it is cached and tagged, so calling it in a dozen components costs
// one query. Never fetch it from the client.

export async function getStrings(): Promise<Strings> {
  "use cache";
  cacheLife("hours");
  cacheTag(tags.strings);

  try {
    const rows = await prisma.contentString.findMany({
      select: { key: true, value: true },
    });
    const out = { ...STRING_DEFAULTS } as Strings;
    for (const row of rows) {
      // Unknown keys are ignored (an old row must not crash a page); blank
      // values are treated as "not set" so clearing a field in the admin
      // restores the committed copy instead of printing nothing.
      if (row.key in STRING_DEFAULTS && row.value.trim()) {
        out[row.key as StringKey] = row.value;
      }
    }
    return out;
  } catch {
    // A database outage degrades to the committed copy. It is the one place
    // where failing open is better than failing closed.
    return { ...STRING_DEFAULTS };
  }
}

export interface LinkItemView {
  id: string;
  label: string;
  href: string;
  icon: string | null;
  isExternal: boolean;
}

export interface LinkGroupView {
  id: string;
  heading: string | null;
  items: LinkItemView[];
}

export type LinkPlacement = "FOOTER" | "SOCIAL" | "UTILITY" | "SHARE";

// No code defaults for links: an empty column renders nothing, which is a
// self-explanatory state. The brand and copyright are ContentStrings instead.
export async function getLinkGroups(placement: LinkPlacement): Promise<LinkGroupView[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(tags.links, tags.linksFor(placement));

  const rows = await prisma.linkGroup.findMany({
    where: { placement, isActive: true },
    orderBy: { order: "asc" },
    select: {
      id: true,
      heading: true,
      items: {
        where: { isActive: true },
        orderBy: { order: "asc" },
        select: {
          id: true,
          label: true,
          href: true,
          icon: true,
          isExternal: true,
        },
      },
    },
  });

  return rows.filter((group) => group.items.length > 0);
}
