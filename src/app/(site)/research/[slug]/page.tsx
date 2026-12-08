import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getOptionalUser } from "@/lib/auth/dal";
import { compileArticleBody } from "@/lib/markdown/render";
import { ArticleContent } from "@/app/components/article-content";

async function canReadResearch(
  researchId: string,
  access: "PUBLIC" | "SUBSCRIBER" | "PAID",
  userId: string | null,
): Promise<boolean> {
  if (access === "PUBLIC") return true;
  if (!userId) return false;

  if (access === "SUBSCRIBER") {
    return Boolean(
      await prisma.subscription.findFirst({
        where: {
          userId,
          status: "ACTIVE",
          expiresAt: { gt: new Date() },
        },
        select: { id: true },
      }),
    );
  }

  return Boolean(
    await prisma.researchPurchase.findFirst({
      where: {
        researchId,
        userId,
        status: "ACTIVE",
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
      select: { id: true },
    }),
  );
}

export default async function ResearchDetailPage({
  params,
}: PageProps<"/research/[slug]">) {
  await connection();
  const { slug } = await params;
  const [research, user] = await Promise.all([
    prisma.research.findFirst({
      where: {
        slug,
        status: "PUBLISHED",
        publishedAt: { not: null, lte: new Date() },
      },
      select: {
        id: true,
        slug: true,
        title: true,
        summary: true,
        description: true,
        content: true,
        access: true,
        price: true,
        publishedAt: true,
        category: { select: { name: true, slug: true } },
        author: { select: { name: true, title: true } },
        cover: { select: { url: true, alt: true } },
      },
    }),
    getOptionalUser(),
  ]);

  if (!research) notFound();
  const allowed = await canReadResearch(research.id, research.access, user?.id ?? null);

  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <nav className="text-sm text-ink-muted">
        <Link href="/research" className="hover:text-brand">Riset Premium</Link>
        <span className="mx-2">›</span>
        <span>{research.category.name}</span>
      </nav>
      <header className="mt-5">
        <p className="text-sm font-bold uppercase text-brand">{research.category.name}</p>
        <h1 className="headline mt-2 text-3xl sm:text-4xl">{research.title}</h1>
        <p className="mt-4 text-xl leading-8 text-ink-soft">{research.summary}</p>
        {research.description && (
          <p className="mt-3 text-base leading-7 text-ink-muted">{research.description}</p>
        )}
      </header>

      {allowed ? (
        <div className="article-prose mt-8 max-w-[42rem]">
          <ArticleContent
            tree={await compileArticleBody(research.id, research.content)}
            videoTitle="Video YouTube"
          />
        </div>
      ) : (
        <section className="mt-8 border border-line-strong bg-surface-muted p-6">
          <h2 className="headline text-xl">
            {research.access === "SUBSCRIBER"
              ? "Konten khusus pelanggan"
              : "Konten berbayar"}
          </h2>
          <p className="mt-2 text-ink-muted">
            {research.access === "SUBSCRIBER"
              ? "Aktifkan langganan Aktualin untuk membaca riset ini."
              : "Beli riset ini untuk mendapatkan akses penuh."}
          </p>
          {research.access === "PAID" && research.price > 0 && (
            <p className="mt-4 font-bold text-brand">
              Rp {new Intl.NumberFormat("id-ID").format(research.price)}
            </p>
          )}
          <Link
            href={`/users/signin?next=/research/${research.slug}`}
            className="mt-5 inline-flex border border-ink px-4 py-2 text-sm font-bold"
          >
            Masuk untuk melanjutkan
          </Link>
        </section>
      )}
    </main>
  );
}
