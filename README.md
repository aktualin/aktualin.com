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
prisma/schema.prisma        Skema DB: User (role ADMIN/WRITER/REVIEWER/CUSTOMER),
                            Category (hierarkis), Topic, Article,
                            ArticleMedia, MediaAsset, ContentString, LinkGroup.
prisma/seed.ts              Data contoh berbahasa Indonesia (fiktif).
src/lib/prisma.ts           Singleton Prisma Client (driver adapter pg).
src/lib/content.ts          Satu-satunya lapisan query. Semua halaman &
                            route handler membaca dari sini. Memakai
                            `use cache` + `cacheLife` (Cache Components).
src/app/api/*               Route handler HTTP (kontrak untuk admin panel /
                            klien lain): articles, categories, most-read,
                            topics, search, auth.
src/app/(site)/*            Halaman publik: beranda, /[category],
                            /artikel/[slug], /topik/[slug], /cari.
src/app/components/*        Komponen UI (header, footer, kartu berita, dll).
src/lib/storage.ts          Klien S3 untuk Supabase Storage (media).
```

## Autentikasi

Login memakai **Sign in with Vercel** (OAuth 2.0 + OIDC, PKCE S256). Tidak ada
kata sandi yang disimpan. Identitas (`sub`, email, nama) berasal dari Vercel;
role dan metadata tetap di tabel `User` di Postgres.

- `/admin/login` — panel redaksi (`ADMIN`, `WRITER`, `REVIEWER`).
- `/users/signin` — akun pembaca (`CUSTOMER`).

Alurnya: `/api/auth/authorize` → halaman Vercel → `/api/auth/callback`.
Callback menautkan `vercelUserId` ke baris `User` yang emailnya cocok
(**invite-only**: email tak dikenal ditolak), lalu membuat sesi JWT + refresh
token milik aplikasi sendiri.

Membuat admin pertama:

```bash
npm run user:admin -- nama@email.com "Nama Lengkap"
```

Lalu login lewat `/admin/login` memakai akun Vercel dengan email tersebut.
Variabel yang dibutuhkan ada di `.env.example` (`NEXT_PUBLIC_VERCEL_APP_CLIENT_ID`,
`VERCEL_APP_CLIENT_SECRET`, `JWT_SECRET`). App OAuth dibuat di Vercel:
**Team Settings → Apps → Create**, scope `openid email profile`, callback
`http://localhost:3000/api/auth/callback` dan domain produksi.
