import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex max-w-6xl flex-col items-center px-4 py-24 text-center">
      <p className="text-sm font-bold uppercase tracking-[0.3em] text-brand">Error 404</p>
      <h1 className="headline mt-3 text-4xl sm:text-5xl">Halaman tidak ditemukan</h1>
      <p className="mt-4 max-w-md text-ink-soft">
        Maaf, halaman yang Anda cari mungkin sudah dipindahkan atau tidak tersedia.
      </p>
      <Link
        href="/"
        className="mt-8 inline-block bg-ink px-6 py-3 text-sm font-semibold text-white hover:bg-brand"
      >
        Kembali ke Beranda
      </Link>
    </main>
  );
}
