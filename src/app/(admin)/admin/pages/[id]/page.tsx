import { connection } from "next/server";

export const instant = false;

import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/dal";
import { getStrings } from "@/lib/settings";
import { loadEditorOptions } from "@/lib/admin/editor-options";
import { Button } from "@/components/ui/button";
import { DeleteButton } from "@/app/(admin)/admin/components/delete-button";
import { deletePageAction } from "../actions";
import { PageEditor } from "../page-editor";

export default async function EditPage({
  params,
  searchParams,
}: PageProps<"/admin/pages/[id]">) {
  await connection();
  const [{ id }, { saved }, , options, strings] = await Promise.all([
    params,
    searchParams,
    requireRole("ADMIN", "WRITER", "REVIEWER"),
    loadEditorOptions(),
    getStrings(),
  ]);

  const page = await prisma.page.findUnique({
    where: { id },
    select: {
      id: true,
      title: true,
      slug: true,
      summary: true,
      content: true,
      status: true,
    },
  });

  if (!page) notFound();

  return (
    <div className="space-y-4">
      {saved && (
        <p className="rounded-lg border border-line-strong bg-surface px-4 py-3 text-sm font-medium text-ink">
          Tersimpan.
        </p>
      )}

      <PageEditor
        videoTitle={strings["article.videoTitle"]}
        options={{ images: options.images }}
        initial={{
          id: page.id,
          title: page.title,
          slug: page.slug,
          summary: page.summary ?? "",
          content: page.content,
          status: page.status,
        }}
      />

      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-6">
        {page.status === "PUBLISHED" && (
          <Button asChild variant="outline">
            <Link href={`/halaman/${page.slug}`} target="_blank">
              Lihat di situs
            </Link>
          </Button>
        )}
        <DeleteButton
          action={deletePageAction}
          id={page.id}
          title={`Hapus halaman "${page.title}"?`}
          description="Tautan footer yang mengarah ke halaman ini akan menjadi tautan mati."
          trigger="Hapus halaman"
          confirmLabel="Hapus halaman"
        />
      </div>
    </div>
  );
}
