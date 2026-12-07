import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/dal";
import { STRING_DEFAULTS, type StringKey } from "@/lib/strings";
import { StringsEditor, type StringField } from "./strings-editor";

// Sibling navigations between admin pages are validated individually, so each
// page opts out of instant navigation on its own.
export const instant = false;

// Long-form copy deserves a textarea; everything else stays a one-line input.
const MULTILINE: StringKey[] = [
  "site.tagline",
  "site.copyright",
  "seo.default.description",
  "topic.index.description",
  "topic.index.metaDescription",
  "search.description",
  "notFound.body",
  "pagination.summary",
];

export default async function StringsPage() {
  await connection();
  await requireRole("ADMIN");

  const rows = await prisma.contentString.findMany({
    select: { key: true, value: true, group: true },
  });

  // The editor shows the effective value: a blank row means "use the committed
  // copy", which is exactly what getStrings() does at read time.
  const stored = new Map(rows.map((row) => [row.key, row]));

  const fields: StringField[] = (Object.keys(STRING_DEFAULTS) as StringKey[]).map((key) => {
    const fallback = STRING_DEFAULTS[key];
    const row = stored.get(key);
    return {
      key,
      group: row?.group ?? key.split(".")[0],
      value: row?.value.trim() ? row.value : fallback,
      fallback,
      multiline: MULTILINE.includes(key),
    };
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Teks situs</h1>
        <p className="mt-1 max-w-2xl text-sm text-ink-muted">
          Semua teks yang dibaca pengunjung selain isi artikel. Mengosongkan sebuah
          kolom akan mengembalikannya ke teks bawaan yang tersimpan di kode.
        </p>
      </div>

      <StringsEditor fields={fields} />
    </div>
  );
}
