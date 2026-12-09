# Fase 1 — Reset total konten

**Status:** ✅ Selesai (2026-12-09)

## Tujuan

Membersihkan seluruh konten lama agar dibangun ulang dari nol.

> **Tanpa backup (sesuai keputusan user).** Penghapusan bersifat permanen dan tidak bisa dibatalkan.

## Checklist

### Hapus (urutan FK)
- [x] `SearchIndexJob` → `SearchChunk`
- [x] `ArticlePublishLog` → `ArticleRevision` → `ArticleMedia` → `Article`
- [x] `ResearchPurchase` → `Research`
- [x] `Topic` → `Category`
- [x] `Page`
- [x] `LinkItem` → `LinkGroup`
- [x] `MediaAsset` (avatar user otomatis null)
- [x] Semua file di bucket `aktualin`
- [x] `ContentString`

### Verifikasi
- [x] Semua tabel terdampak = 0 baris
- [x] Tidak ada orphan record
- [x] `User` tetap 8 baris
- [x] Bucket kosong
- [x] Auth/login tetap berfungsi

## Gate

Konten 0, user/auth utuh, tanpa orphan, bucket kosong.

## Catatan

- Jangan hapus extension `vector`/`pg_cron`, bucket, env, atau skema.
- `src/lib/strings.ts` tetap jadi sumber copy default.
- Tidak ada rollback; pastikan wipe hanya dijalankan setelah konfirmasi terakhir.
