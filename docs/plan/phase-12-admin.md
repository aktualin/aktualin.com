# Fase 12 — Admin panel pendukung

**Status:** ✅ Selesai (diverifikasi 2026-12-09)

> `/admin/kandidat` (filter/score/sumber, verifikasi/tolak/restore, buat draft AI + fallback openrouter/free) dan `/admin/ekonomi` (sinkron kurs 1y, CRUD indikator resmi bertanggal). Menu sidebar ditambah. Guard ADMIN. (/admin/ai & /admin/newsletter sudah ada dari fase sebelumnya.)

## Tujuan

Semua operasi bisa dilakukan dari admin tanpa akses DB langsung.

## Checklist

- [x] `/admin/kandidat` (daftar, skor, filter, verifikasi/tolak/restore, buat draft, sumber)
- [x] `/admin/ai` (provider, ganti key/model/baseURL, budget, status run, resume/stop)
- [x] `/admin/ekonomi` (input/refresh indikator, histori kurs)
- [x] `/admin/newsletter` (pelanggan, tulis, riwayat)
- [x] Menu sidebar baru
- [x] Key selalu tersamar
- [x] Role guard (ADMIN only)

## Gate

Admin bisa menjalankan seluruh alur tanpa akses DB.

## File

`src/app/(admin)/admin/{kandidat,ai,ekonomi,newsletter}/*`, `src/app/(admin)/admin/components/admin-shell.tsx`
