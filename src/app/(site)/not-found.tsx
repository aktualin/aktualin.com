import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex max-w-6xl flex-col items-center px-4 py-24 text-center">
      <p className="font-serif text-6xl font-bold text-brand">404</p>
      <h1 className="headline mt-3 text-4xl sm:text-5xl">Halaman tidak ditemukan</h1>
      <p className="article-prose mt-4 max-w-md text-lg text-ink-soft">
        Maaf, halaman yang Anda cari mungkin sudah dipindahkan atau tidak tersedia.
      </p>
      <Link
        href="/"
        className="mt-8 inline-block rounded-lg bg-brand px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-brand-dark"
      >
        Kembali ke Beranda
      </Link>
    </main>
  );
}
