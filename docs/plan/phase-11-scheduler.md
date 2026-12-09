# Fase 11 — Scheduler publikasi

**Status:** ✅ Selesai & live (diverifikasi 2026-12-09)

> Gate `src/lib/publish.ts`. Route `/api/cron/publish` live di produksi dengan `CRON_SECRET` (env Vercel prod terpasang; tanpa/salah secret → 401). Jadwal */5 menit dijalankan pg_cron dari Supabase: job SQL fallback `publish-scheduled-articles` + job HTTP `publish-via-http` (pg_net → https://www.aktualin.com/api/cron/publish, secret di tabel `cron_config` ber-RLS — vault tidak terbaca role postgres aplikasi). Terverifikasi: `net._http_response` mencatat 200 `{"success":true,...}` dari panggilan terjadwal & panggilan manual. Catatan: cron `*/5` di `vercel.json` dihapus — paket Vercel Hobby hanya mengizinkan cron harian; jalur DB-side sudah menanggung */5.

## Tujuan

Artikel terjadwal terbit otomatis lewat pg_cron tanpa intervensi manual.

## Checklist

- [x] Gate verifikasi (≥2 sumber, angka bertrace=warning, tanpa frasa terlarang/body kosong/deleted)
- [~] `SCHEDULED` dengan jam tersebar (mekanisme publish siap; penjadwalan jam tersebar dilakukan editor/sistem saat set SCHEDULED)
- [x] `pg_cron` tiap 5 menit (job publish-scheduled-articles aktif)
- [x] `pg_net` → `/api/cron/publish` + `CRON_SECRET` (aktif; secret di `cron_config` RLS; respons 200 terverifikasi di `net._http_response`)
- [x] Update `PUBLISHED` + `ArticlePublishLog`
- [x] Revalidate cache (`invalidateArticle`)
- [x] Fallback SQL langsung (`publish_scheduled_articles()`)
- [x] Uji publish tepat waktu (prod: 401 tanpa secret; 200 dry-run dengan secret; pg_net terjadwal 200. publish end-to-end terbukti: artikel pabrik baterai Karawang diterbitkan cron live (PUBLISHED + ArticlePublishLog, halaman publik 200). 2026-12-09: 18 draft tersisa (semua lolos gate ≥2 sumber + cover) dijadwalkan & diterbitkan cron produksi → total 19 PUBLISHED, 0 DRAFT; news-sitemap memuat 19 URL)

## Gate

Artikel terbit sesuai jam, log tercatat, cache terupdate.

## File

`src/app/api/cron/publish/route.ts`, `supabase/migrations/*`, `vercel.json`
