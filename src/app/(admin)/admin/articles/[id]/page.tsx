import { connection } from "next/server";

// Sibling navigations between admin pages are still validated, so each page
// opts out individually; the layout flag only covers entering the panel.
export const instant = false;
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/dal";
import { getStrings } from "@/lib/settings";
import { loadEditorOptions, toDateTimeLocal } from "@/lib/admin/editor-options";
import { ArticleEditor } from "@/app/(admin)/admin/components/article-editor";
import { Button } from "@/components/ui/button";
import {
  archiveArticleAction,
  cancelScheduleAction,
  deleteArticleAction,
  publishArticleAction,
  restoreArticleRevisionAction,
  unpublishArticleAction,
} from "@/app/(admin)/admin/actions";
import { DeleteButton } from "@/app/(admin)/admin/components/delete-button";

export default async function EditArticlePage({
  params,
  searchParams,
}: PageProps<"/admin/articles/[id]">) {
  await connection();
  const [{ id }, { saved }, user, options, strings] = await Promise.all([
    params,
    searchParams,
    requireRole("ADMIN", "WRITER", "REVIEWER"),
    loadEditorOptions(),
    getStrings(),
  ]);

  const article = await prisma.article.findUnique({
    where: { id },
    select: {
      id: true,
      title: true,
      slug: true,
      kicker: true,
      summary: true,
      content: true,
      contentJson: true,
      contentHtml: true,
      categoryId: true,
      authorId: true,
      status: true,
      format: true,
      readMinutes: true,
      publishedAt: true,
      scheduledAt: true,
      coverId: true,
      isBreaking: true,
      isFeatured: true,
      isLive: true,
      seoTitle: true,
      seoDescription: true,
      seoKeywords: true,
      canonicalUrl: true,
      noIndex: true,
      socialImageId: true,
      topics: { select: { id: true } },
    },
  });

  if (!article) notFound();
  const revisions = await prisma.articleRevision.findMany({
    where: { articleId: article.id },
    orderBy: { revisionNumber: "desc" },
    take: 20,
    select: { id: true, revisionNumber: true, title: true, createdAt: true },
  });

  return (
    <div className="space-y-4">
      {saved && (
        <p className="rounded-lg border border-line-strong bg-surface px-4 py-3 text-sm font-medium text-ink">
          Tersimpan.
        </p>
      )}

      <ArticleEditor
        videoTitle={strings["article.videoTitle"]}
        options={options}
        initial={{
          id: article.id,
          title: article.title,
          slug: article.slug,
          kicker: article.kicker ?? "",
          summary: article.summary,
          content: article.content,
          contentJson: article.contentJson,
          contentHtml: article.contentHtml ?? undefined,
          categoryId: article.categoryId,
          authorId: article.authorId,
          status: article.status,
          format: article.format,
          readMinutes: article.readMinutes,
          publishedAt: toDateTimeLocal(article.publishedAt),
          scheduledAt: toDateTimeLocal(article.scheduledAt),
          coverId: article.coverId ?? "",
          topicIds: article.topics.map((topic) => topic.id),
          isBreaking: article.isBreaking,
          isFeatured: article.isFeatured,
          isLive: article.isLive,
          seoTitle: article.seoTitle ?? "",
          seoDescription: article.seoDescription ?? "",
          seoKeywords: article.seoKeywords ?? "",
          canonicalUrl: article.canonicalUrl ?? "",
          socialImageId: article.socialImageId ?? "",
          noIndex: article.noIndex,
        }}
      />

      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-6">
        <Button asChild variant="outline">
          <Link href={`/admin/articles/${article.id}/preview`} target="_blank">
            Pratinjau privat
          </Link>
        </Button>
        {article.status === "PUBLISHED" && (
          <>
            <Button asChild variant="outline">
              <Link href={`/artikel/${article.slug}`} target="_blank">
                Lihat di situs
              </Link>
            </Button>
            {user.role !== "WRITER" && (
              <DeleteButton
                action={unpublishArticleAction}
                id={article.id}
                title="Tarik artikel dari publikasi?"
                description="Artikel menjadi draf pribadi dan tidak akan tampil di situs."
                trigger="Batalkan publikasi"
                confirmLabel="Tarik publikasi"
              />
            )}
          </>
        )}
        {article.status !== "PUBLISHED" && article.status !== "ARCHIVED" && user.role !== "WRITER" && (
          <DeleteButton
            action={publishArticleAction}
            id={article.id}
            title="Terbitkan artikel sekarang?"
            description="Artikel akan langsung tampil di situs dan feed publik."
            trigger="Terbitkan sekarang"
            confirmLabel="Terbitkan"
          />
        )}
        {article.status === "SCHEDULED" && user.role !== "WRITER" && (
          <DeleteButton
            action={cancelScheduleAction}
            id={article.id}
            title="Batalkan jadwal publikasi?"
            description="Artikel akan kembali menjadi draf pribadi."
            trigger="Batalkan jadwal"
            confirmLabel="Batalkan jadwal"
          />
        )}
        {article.status !== "ARCHIVED" && user.role !== "WRITER" && (
          <DeleteButton
            action={archiveArticleAction}
            id={article.id}
            title="Arsipkan artikel?"
            description="Artikel keluar dari daftar dan feed normal tetapi riwayatnya tetap tersimpan."
            trigger="Arsipkan"
            confirmLabel="Arsipkan"
          />
        )}
        {user.role === "ADMIN" ? (
          <DeleteButton
            action={deleteArticleAction}
            id={article.id}
            title={`Hapus "${article.title}"?`}
            description="Tindakan ini tidak bisa dibatalkan."
            trigger="Hapus artikel"
            confirmLabel="Hapus artikel"
          />
        ) : (
          <p className="text-sm text-ink-muted">
            Hanya administrator yang dapat menghapus artikel.
          </p>
        )}
      </div>
    </div>
  );
}
