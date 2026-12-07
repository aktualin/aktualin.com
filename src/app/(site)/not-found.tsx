import Link from "next/link";
import { getStrings } from "@/lib/settings";

export default async function NotFound() {
  const strings = await getStrings();

  return (
    <main className="mx-auto flex max-w-6xl flex-col items-center px-4 py-24 text-center">
      <p className="font-serif text-6xl font-bold text-brand">{strings["notFound.code"]}</p>
      <h1 className="headline mt-3 text-4xl sm:text-5xl">{strings["notFound.title"]}</h1>
      <p className="article-prose mt-4 max-w-md text-lg text-ink-soft">
        {strings["notFound.body"]}
      </p>
      <Link
        href="/"
        className="mt-8 inline-block rounded-lg bg-brand px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-brand-dark"
      >
        {strings["notFound.cta"]}
      </Link>
    </main>
  );
}
