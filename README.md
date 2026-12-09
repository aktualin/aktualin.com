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

Login memakai **Supabase Auth**: email + kata sandi, plus SSO Google/Apple.

- Identitas, kata sandi, konfirmasi email dan sesi disimpan Supabase di
  `auth.users` / `auth.sessions` — semua akun terlihat di dashboard
  **Authentication → Users**.
- Tabel `public."User"` hanya metadata, dengan `id` = UUID user Supabase:
  role, nama, byline, bio, avatar, status aktif, `lastLoginAt`.
- Sesi memakai cookie Supabase (`@supabase/ssr`); `src/proxy.ts` yang memperbarui
  token, `src/lib/auth/dal.ts` yang memutuskan siapa boleh masuk ke mana.

Pintu masuk:

- `/admin/login` — panel redaksi (`ADMIN`, `WRITER`, `REVIEWER`).
- `/users/signin` — masuk akun pembaca (`CUSTOMER`).
- `/users/daftar` — daftar akun pembaca mandiri (role otomatis `CUSTOMER`).
- `/lupa-sandi` — minta tautan reset kata sandi.
- `/reset-sandi` — atur kata sandi baru setelah membuka tautan email.

Saat sudah masuk, header situs publik menampilkan email akun di kanan atas.
Klik untuk membuka dropdown berisi akun saya/notifikasi email (pembaca), panel
redaksi (staf), dan tombol keluar di paling bawah. Identitas diambil dari
`/api/account` setelah halaman dimuat supaya halaman publik tetap bisa di-cache.

SSO disiapkan untuk Google dan Apple. Aktifkan provider di Supabase
**Authentication → Providers**, lalu daftarkan URL redirect:

```
https://aktualin.com/auth/callback
http://localhost:3000/auth/callback
```

Callback yang sama menangani OAuth (`?code=`) dan tautan email recovery
(`?token_hash=&type=recovery`). Jika template email Supabase dikustomisasi,
arahkan tautan recovery ke:

```
{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=recovery&audience=users&next=/reset-sandi%3Faudience%3Dusers
```

Akun pembaca bisa dibuat sendiri lewat `/users/daftar` atau oleh admin dari
`/admin/users` (email + kata sandi). Email tanpa metadata row akan ditolak saat
login. Skrip admin:

```bash
npm run user:admin -- nama@email.com "Nama Lengkap" "kata-sandi-awal"
```

Untuk memindahkan baris `User` lama ke Supabase Auth (sekaligus menuliskan
kata sandi sementara ke `prisma/user-credentials.local.txt`):

```bash
npm run user:migrate
```

Variabel yang dibutuhkan ada di `.env.example`
(`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
`SUPABASE_SERVICE_ROLE_KEY`).

## Pencarian semantik

Pencarian artikel dan riset memakai PostgreSQL Full-Text Search dan pgvector
secara bersamaan. Embedding dibuat lokal dengan Transformers.js menggunakan
model `Supabase/gte-small`, mean pooling, dan normalisasi. Setiap vektor berukuran
384 dan disimpan sebagai `extensions.vector(384)` di Supabase PostgreSQL.

- Pencarian publik: `GET /api/v1/search?q=...`
- Pencarian lama: `GET /api/search?q=...` tetap tersedia
- Frontend pencarian: `/cari`
- Worker lokal: `npm run search:index -- --limit 50`

Endpoint v1 mendukung filter `content_type`, `format` (dapat diulang),
`category`, `author`, `date_from`, `date_to`, `time_range`, `sort`, `page`,
dan `limit`. Halaman `/cari` menampilkan hasil editorial dengan thumbnail dan
filter format, kanal, periode, jenis konten, serta urutan relevansi/terbaru.

Worker membaca antrean `SearchIndexJob`, menghitung chunk Markdown, membuat
embedding, dan menulis ulang vector/chunk database. Tidak ada API embedding
eksternal dan tidak diperlukan credential penyedia embedding.

Deploy PostgreSQL harus mengaktifkan migration
`20261208230000_unified_semantic_search`, diikuti
`20261208231500_article_search_formats` dan
`20261208232000_search_filters_thumbnails`. Migration tersebut menambahkan
extension `vector`, tsvector, HNSW cosine index, model penelitian, pembelian,
langganan, RLS, dan metadata format artikel untuk filter pencarian.
