# Aktualin

Portal berita bergaya BBC — frontend dibangun dengan **Next.js 16 (App Router)**,
**React 19**, **Tailwind CSS 4**, dan **Prisma ORM 7 + PostgreSQL**.

Semua konten (kategori, topik, artikel, gambar, penulis) **dinamis dari database**.
Hanya tata letak komponen yang di-hardcode di kode.

## Menjalankan secara lokal

```bash
npm install
```

Siapkan `.env` dari contoh lalu arahkan `DATABASE_URL` ke PostgreSQL Anda:

```bash
cp .env.example .env
```

Terapkan skema dan isi data contoh:

```bash
npx prisma migrate dev     # buat/terapkan migrasi + generate client
npx prisma db seed         # isi kategori, topik, artikel, gambar contoh
```

Jalankan server pengembangan:

```bash
npm run dev                # http://localhost:3000
```

> **Catatan build:** `next build` harus berjalan dengan `NODE_ENV=production`.
> Jika shell Anda menetapkan `NODE_ENV=development`, jalankan
> `NODE_ENV=production npm run build`.

## Arsitektur data

```
prisma/schema.prisma        Skema DB: User (role ADMIN/WRITER/REVIEWER),
                            Category (hierarkis), Topic, Article,
                            ArticleImage (galeri multi-gambar), ArticleBlock.
prisma/seed.ts              Data contoh berbahasa Indonesia (fiktif).
src/lib/prisma.ts           Singleton Prisma Client (driver adapter pg).
src/lib/content.ts          Satu-satunya lapisan query. Semua halaman &
                            route handler membaca dari sini. Memakai
                            `use cache` + `cacheLife` (Cache Components).
src/app/api/*               Route handler HTTP (kontrak untuk admin panel /
                            klien lain): articles, categories, most-read,
                            topics, search.
src/app/(site)/*            Halaman publik: beranda, /[category],
                            /artikel/[slug], /topik/[slug], /cari.
src/app/components/*        Komponen UI (header, footer, kartu berita, dll).
```

Gambar artikel bisa **lebih dari satu**: satu sampul (`isCover`) plus galeri
yang disisipkan ke dalam isi artikel lewat `ArticleBlock` bertipe `IMAGE`.

## Rencana lanjutan (belum dibangun)

- **Halaman admin** `/admin` untuk pengelolaan konten dengan alur editorial
  berbasis role: `ADMIN`, `WRITER`, `REVIEWER` (enum `UserRole` sudah ada di skema).
- **Upload gambar ke Cloudflare R2** (S3-compatible). Variabel sudah
  disiapkan di `.env.example` (`R2_*`); `ArticleImage.storageKey` menyimpan
  object key agar file bisa diganti/dihapus dari admin panel.
- **Autentikasi** untuk admin panel.
