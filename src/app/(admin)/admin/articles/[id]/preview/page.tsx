import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/dal";
import { compileArticleBody } from "@/lib/markdown/render";
import { ArticleContent } from "@/app/components/article-content";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function ArticlePreviewPage({
  params,
}: PageProps<"/admin/articles/[id]/preview">) {
  await requireRole("ADMIN", "WRITER", "REVIEWER");
  const { id } = await params;
  const article = await prisma.article.findFirst({
    where: { id, deletedAt: null },
    include: {
      category: { select: { name: true, slug: true } },
      author: { select: { name: true, title: true, avatar: { select: { url: true } } } },
      cover: { select: { url: true, alt: true, caption: true, credit: true } },
      topics: { select: { name: true, slug: true } },
    },
  });
  if (!article) notFound();

  const tree = await compileArticleBody(article.id, article.content);

  return (
    <main className="mx-auto max-w-4xl pb-16">
      <div className="mb-6 flex items-center justify-between rounded-lg border border-amber-300 bg-amber-50 px-4 py-3">
        <div>
          <p className="text-sm font-semibold text-amber-900">Mode pratinjau pribadi</p>
          <p className="text-xs text-amber-800">Konten ini tidak dapat diindeks atau dibuka publik.</p>
        </div>
        <Link href={`/admin/articles/${article.id}`} className="text-sm font-semibold text-ink underline">
          Kembali ke editor
        </Link>
      </div>
      <article>
        <nav className="text-sm text-ink-muted">
          <Link href="/" className="hover:text-brand">Beranda</Link>
          <span className="mx-2">›</span>
          <span className="font-semibold">{article.category.name}</span>
        </nav>
        <header className="mt-4">
          {article.kicker && <p className="text-sm font-semibold text-brand">{article.kicker}</p>}
          <h1 className="headline mt-2 text-3xl sm:text-4xl lg:text-[2.75rem]">{article.title}</h1>
          <p className="article-prose mt-4 text-xl leading-8 text-ink-soft">{article.summary}</p>
          <div className="mt-5 flex items-center gap-3 border-y border-line py-4">
            {article.author.avatar?.url && (
              <Image src={article.author.avatar.url} alt={article.author.name} width={44} height={44} className="rounded-full" />
            )}
            <div className="text-sm">
              <p className="font-bold">{article.author.name}</p>
              {article.author.title && <p className="text-ink-muted">{article.author.title}</p>}
            </div>
            <p className="ml-auto text-xs text-ink-muted">
              {article.publishedAt ? formatDateTime(article.publishedAt.toISOString()) : "Belum diterbitkan"}
            </p>
          </div>
        </header>
        {article.cover && (
          <figure className="mt-6">
            <div className="relative aspect-[16/9] overflow-hidden rounded-lg">
              <Image src={article.cover.url} alt={article.cover.alt} fill sizes="(min-width: 1024px) 720px, 100vw" className="object-cover" />
            </div>
            {(article.cover.caption || article.cover.credit) && (
              <figcaption className="mt-2 text-xs text-ink-muted">
                {article.cover.caption}
                {article.cover.credit && <span className="ml-1">({article.cover.credit})</span>}
              </figcaption>
            )}
          </figure>
        )}
        <div className="article-prose mt-6 max-w-[42rem]">
          <ArticleContent tree={tree} videoTitle="Putar video" />
        </div>
      </article>
    </main>
  );
}
