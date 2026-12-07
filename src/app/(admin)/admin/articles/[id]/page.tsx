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
import { deleteArticleAction } from "@/app/(admin)/admin/actions";
import { ConfirmSubmit } from "@/app/(admin)/admin/components/confirm-submit";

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
      categoryId: true,
      authorId: true,
      status: true,
      readMinutes: true,
      publishedAt: true,
      coverId: true,
      isBreaking: true,
      isFeatured: true,
      isLive: true,
      topics: { select: { id: true } },
    },
  });

  if (!article) notFound();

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
          categoryId: article.categoryId,
          authorId: article.authorId,
          status: article.status,
          readMinutes: article.readMinutes,
          publishedAt: toDateTimeLocal(article.publishedAt),
          coverId: article.coverId ?? "",
          topicIds: article.topics.map((topic) => topic.id),
          isBreaking: article.isBreaking,
          isFeatured: article.isFeatured,
          isLive: article.isLive,
        }}
      />

      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-6">
        {article.status === "PUBLISHED" && (
          <Button asChild variant="outline">
            <Link href={`/artikel/${article.slug}`} target="_blank">
              Lihat di situs
            </Link>
          </Button>
        )}
        {user.role === "ADMIN" ? (
          <form action={deleteArticleAction}>
            <input type="hidden" name="id" value={article.id} />
            <ConfirmSubmit
              message={`Hapus "${article.title}"? Tindakan ini tidak bisa dibatalkan.`}
            >
              Hapus artikel
            </ConfirmSubmit>
          </form>
        ) : (
          <p className="text-sm text-ink-muted">
            Hanya administrator yang dapat menghapus artikel.
          </p>
        )}
      </div>
    </div>
  );
}
