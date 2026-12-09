# Fase 0 — Audit & verifikasi teknis

**Status:** ✅ Selesai (2026-12-09)

## Tujuan

Memastikan asumsi teknis sebelum menyentuh data atau kode.

## Checklist

- [x] Audit stack: Next.js 16, React 19, Prisma 7, Supabase, Tailwind 4, TipTap, Recharts
- [x] Hitung data awal: 28 artikel, 11 kategori, 4 topik, 45 media, 8 user, 12 page
- [x] Baca skema Prisma & workflow status artikel
- [x] Cek `.env`: DB, Supabase, S3, LLM, SMTP tersedia
- [x] Uji key OpenRouter (`/key`) → valid, budget $10
- [x] Uji RSS: ANTARA, CNN, CNBC, BBC ID, Guardian → OK; Detik RSS down
- [x] Uji kurs historis `api.frankfurter.dev` → OK
- [x] Uji Google Trends RSS (`geo=ID`) → OK
- [x] Uji Openverse API gambar berlisensi → OK
- [x] Cek `pg_cron` terpasang (1.6.4), `pg_net` tersedia
- [x] Cek SMTP Zoho: `mail.zoho.com:465`, user `info@aktualin.com`
- [x] Cek logo `public/logo.png` (2000×2000, transparan)
- [x] Cek akun redaksi `redaksi@aktualin.com` (ADMIN)
- [x] Reddit API → 403, tidak dipakai
- [x] Situs BI memblokir environment → indikator manual/terjadwal

## Gate

✅ Lolos.

## Catatan

- Detik RSS dan situs BI tidak bisa diakses dari environment ini.
- `openrouter/auto` tidak deterministik; disarankan model eksplisit.
