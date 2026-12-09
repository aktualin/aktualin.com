# News Autopilot (viral -> draft -> publish)

Satu pipeline otomatis: ambil berita trending, pilih kandidat viral lintas semua kategori, generate draft AI, pasang cover berlisensi, lalu publish kalau lolos gate. Jika gate gagal, artikel ditahan di `IN_REVIEW` (tidak dipaksa tayang).

## Cara kerja

1. `pg_cron` (`news-autopilot`, tiap 15 menit) memanggil `run_news_autopilot()` (SQL).
2. Fungsi SQL membaca `site_url` + `cron_secret` dari `public.cron_config` lalu `pg_net` POST ke `https://<site>/api/cron/news-autopilot?limit=1`.
3. Route `src/app/api/cron/news-autopilot/route.ts` memverifikasi `CRON_SECRET`, lalu menjalankan `runAutopilot()`.
4. `runAutopilot()` (`src/lib/news/autopilot.ts`):
   - ambil lock `news_autopilot_lock` (anti tumpang-tindih, lease 15 menit);
   - ingest RSS/Google Trends jika stok kandidat basi > 30 menit (`runIngest`);
   - pilih 1 kandidat terbaik (semua kategori, <48 jam, >=2 outlet, trendingScore tertinggi, round-robin kategori);
   - generate draft (`generateDraftForCandidate`) — 1 kandidat = 1 artikel DRAFT;
   - pasang cover Openverse/Wikimedia (`attachCoverForArticle`), best-effort;
   - evaluasi `evaluatePublishGate()`: lolos => `PUBLISHED` + `ArticlePublishLog` + invalidate cache; gagal => `IN_REVIEW` + alasan.
5. Hasil dikembalikan sebagai JSON dan tercatat di `net._http_response`.

## Jalankan manual

```bash
# simulasi, tanpa tulis DB/LLM
npm run news:autopilot -- --dry-run

# jalankan 1 artikel (ingest jika stok basi)
npm run news:autopilot -- --limit 1

# paksa lewati ingest
npm run news:autopilot -- --limit 1 --skip-ingest
```

Trigger endpoint (butuh CRON_SECRET):

```bash
curl -X POST "https://www.aktualin.com/api/cron/news-autopilot?limit=1&dry=1" \
  -H "Authorization: Bearer $CRON_SECRET"
```

## Setup produksi (sekali)

1. Pastikan env Vercel: `CRON_SECRET`, `DATABASE_URL`/`DIRECT_URL`, `NEXT_PUBLIC_SUPABASE_*`, `SUPABASE_S3_*`, dan provider AI aktif di `/admin/ai` (punya kredit/budget).
2. Pastikan `cron_config` sudah terisi (sudah dipakai publish scheduler):
   ```sql
   insert into public.cron_config(name, value) values
     ('site_url', 'https://www.aktualin.com'),
     ('cron_secret', '<CRON_SECRET_YANG_SAMA>')
   on conflict (name) do update set value = excluded.value;
   ```
3. Terapkan migration: `prisma/migrations/*_news_autopilot_cron/migration.sql` (atau `prisma migrate deploy`).
4. Deploy kode (route `/api/cron/news-autopilot`).

## Verifikasi

```sql
-- job terdaftar
select jobid, jobname, schedule, command, active from cron.job where jobname = 'news-autopilot';

-- hasil HTTP terakhir
select id, status_code, content, created
from net._http_response order by created desc limit 10;

-- run cron terakhir
select * from cron.job_run_details order by start_time desc limit 10;
```

## Kontrol

- Pause: `select cron.unschedule(jobid) from cron.job where jobname = 'news-autopilot';`
- Ubah frekuensi: unschedule lalu `cron.schedule('news-autopilot', '*/30 * * * *', $$select public.run_news_autopilot()$$);`
- Naikkan volume: ubah `?limit=1` di fungsi SQL dan/atau set env `NEWS_AUTOPILOT_LIMIT` + `NEWS_AUTOPILOT_DAILY_CAP`.
- Kunci manual: `delete from public.news_autopilot_lock;` (hanya jika run benar-benar macet).

## Guardrail

- Hanya kandidat dengan **>=2 outlet independen** yang dipilih otomatis (aman untuk gate).
- Gate gagal => `IN_REVIEW` + `ArticlePublishLog` (tidak publish).
- `candidateId` unik + status `USED` => tidak ada draft ganda.
- Lock mencegah run tumpang-tindih.
- Daily cap default 96 (env `NEWS_AUTOPILOT_DAILY_CAP`).
- `BudgetExhaustedError` menghentikan run dengan bersih (kandidat tetap `NEW`).

## Batasan

- "Viral/FYP" tidak bisa dijamin; yang dioptimalkan adalah sinyal trending (Google Trends ID, coverage, recency) dan kecepatan tayang.
- Vercel Hobby max durasi fungsi 300 detik; 1 artikel/run aman. Jangan naikkan limit tinggi tanpa memisah ingest/produce.
- Angka di artikel adalah sinyal peringatan (warning), bukan blok keras; tetap ada jejak `ArticlePublishLog`.
