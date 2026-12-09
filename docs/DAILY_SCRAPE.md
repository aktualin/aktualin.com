# Daily Scrape (SerpAPI / Halaman) — 07:00 WIB

Fitur ini mengambil berita viral dari SerpAPI (Google News) atau URL halaman, mengekstrak konten (tanpa LLM), lalu **langsung menerbitkan** artikel sebagai kutipan + link sumber. Notifikasi dikirim ke Telegram saat mulai dan selesai.

## Alur

1. `pg_cron` job `daily-scrape` berjalan **00:00 UTC = 07:00 WIB** (sekali sehari).
2. SQL `run_daily_scrape()` memanggil `POST /api/cron/scrape-daily` lewat `pg_net` dengan `CRON_SECRET` (sama seperti scheduler publish).
3. Route memuat `ScrapeSource` aktif dari DB, lalu untuk tiap sumber:
   - `SERPAPI`: query Google News (`tbm=nws, gl=id, hl=id`) via SerpAPI, ambil link artikel.
   - `PAGE`: buka URL, ambil link artikel (selector opsional) atau treat URL sebagai artikel.
4. Tiap URL artikel: fetch HTML → Readability → Markdown (tanpa LLM) → ambil `og:image` ke Supabase Storage (cover) → dedupe (`originalUrl` / judul).
5. Buat `Article` status **PUBLISHED** (`publishedAt=now`) berisi kutipan + tautan sumber, `canonicalUrl` ke sumber asli, `ArticleSource` + `ArticlePublishLog` + revision.
6. Invalidate cache + enqueue search index.
7. Kirim rekap ke Telegram.

## Konfigurasi `.env`

```env
# SerpAPI
SERPAPI_ENDPOINT="https://serpapi.com/search?engine=google"
SERPAPI_KEY="..."
SERPAPI_LOCATION="Indonesia"
SERPAPI_TIMEOUT="10000"
SERPAPI_MAX_RETRIES=3

# Telegram
TELEGRAM_BOT_TOKEN="..."   # dari @BotFather (WAJIB di-rotate jika pernah terekspos)
TELEGRAM_CHAT_ID="8273607469"

# Scrape
SCRAPER_DAILY_CAP=50
SCRAPER_AUTHOR_EMAIL=redaksi-otomatis@aktualin.com

# Cron (sudah ada)
CRON_SECRET="..."
NEXT_PUBLIC_SITE_URL="https://aktualin.com"
```

> **PENTING:** Token bot yang pernah ditempel di chat harus di-revoke lewat @BotFather (`/revoke`) lalu ganti dengan token baru.

## Admin

Buka `/admin/scrape` (ADMIN):
- tambah sumber (PAGE / SERPAPI), target URL/query, kategori, `maxItems`, selector opsional;
- toggle aktif/nonaktif, hapus;
- tombol **Run** / **Test (dry-run)** per sumber atau semua;
- tombol **Tambah sumber contoh SerpAPI** (seed 4–5 query viral/trending).

## Seed sumber contoh

Di admin klik "Tambah sumber contoh SerpAPI", atau via SQL/Prisma. Contoh default:
- `berita viral hari ini Indonesia` (viral)
- `berita terpopuler Indonesia hari ini` (viral)
- `berita trending nasional Indonesia hari ini` (nasional)
- `berita teknologi trending Indonesia hari ini` (teknologi)
- `berita ekonomi populer Indonesia hari ini` (ekonomi)

## Cron / Supabase

Migration: `prisma/migrations/20261210000000_daily_scrape/migration.sql` membuat tabel + fungsi + jadwal.

Pastikan `cron_config` berisi:
```sql
insert into public.cron_config(name, value) values
  ('site_url','https://www.aktualin.com'),
  ('cron_secret','<CRON_SECRET_SAMA_DENGAN_ENV>')
on conflict (name) do update set value = excluded.value;
```

Verifikasi:
```sql
select jobid, jobname, schedule, active from cron.job where jobname = 'daily-scrape';
select status_code, content, created from net._http_response order by created desc limit 10;
```

Tes manual endpoint:
```bash
curl -X POST "https://www.aktualin.com/api/cron/scrape-daily?dry=1" \
  -H "Authorization: Bearer $CRON_SECRET"
```

## Catatan penting

- **Tanpa LLM**: ekstraksi pakai Readability + Turndown (HTML→Markdown).
- **Default aman**: kutipan (bukan full text) + link sumber + `canonicalUrl` ke sumber asli. `allowFullText` per sumber ada, tapi default OFF (risiko hak cipta).
- **Tanpa review**: artikel langsung `PUBLISHED` (sesuai permintaan). Tetap tercatat di `ArticlePublishLog` dan bisa di-unpublish.
- **Dedupe**: `originalUrl` dan kemiripan judul; URL sama tidak diimpor ulang.
- **Batas**: `SCRAPER_DAILY_CAP` (default 50) dan `maxItems` per sumber.
- **"Viral" tidak dijamin**: SerpAPI/Google News meningkatkan peluang, bukan jaminan FYP.
- Beberapa situs blokir bot/Cloudflare; item gagal dilewati dan dilaporkan ke Telegram/log.
