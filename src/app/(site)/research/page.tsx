import Link from "next/link";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";

export default async function ResearchIndexPage() {
  await connection();
  const researches = await prisma.research.findMany({
    where: {
      status: "PUBLISHED",
      publishedAt: { not: null, lte: new Date() },
    },
    orderBy: [{ isFeatured: "desc" }, { publishedAt: "desc" }],
    select: {
      id: true,
      slug: true,
      title: true,
      summary: true,
      access: true,
      price: true,
      category: { select: { name: true } },
    },
  });

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="headline text-3xl">Riset Premium</h1>
      <span className="section-rule mt-3" aria-hidden />
      {researches.length === 0 ? (
        <p className="mt-8 text-ink-muted">Belum ada riset yang diterbitkan.</p>
      ) : (
        <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {researches.map((research) => (
            <article key={research.id} className="border-t border-line-strong pt-4">
              <p className="text-xs font-bold uppercase text-ink-muted">
                {research.category.name}
                {research.access !== "PUBLIC" ? ` · ${research.access.toLowerCase()}` : ""}
              </p>
              <Link href={`/research/${research.slug}`} className="group">
                <h2 className="headline mt-2 text-xl group-hover:underline">{research.title}</h2>
              </Link>
              <p className="mt-2 text-sm leading-6 text-ink-muted">{research.summary}</p>
              {research.access === "PAID" && research.price > 0 && (
                <p className="mt-3 text-sm font-bold text-brand">
                  Rp {new Intl.NumberFormat("id-ID").format(research.price)}
                </p>
              )}
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
