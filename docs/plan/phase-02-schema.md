# Fase 2 — Skema baru & migration

**Status:** ✅ Selesai (2026-12-09) — skema, migration, generate, dan `tsc` bersih

## Tujuan

Menambah tabel provenance berita, AI, ekonomi, newsletter, dan lampiran file.

## Checklist

### Berita
- [x] `NewsSource` (media, RSS, kategori default, bobot, negara, aktif)
- [x] `NewsCandidate` (judul asli/editorial, URL, media, tanggal, kategori, ringkasan, skor, verifikasi, clusterKey)
- [x] `CandidateSource`
- [x] `ArticleSource`
- [x] Kolom `Article`: `originalTitle`, `originalUrl`, `originalPublishedAt`, `verificationStatus`, `trendingScore`, `aiAssisted`, `aiModel`, `candidateId` + relasi `candidate` & `sources`

### AI
- [x] `AiProvider` (key terenkripsi, baseUrl, model, budget, aktif, saldo)
- [x] `AiRun` (`RUNNING/PAUSED_BUDGET/COMPLETED/FAILED`)
- [x] `AiUsage` (token in/out, biaya)

### Ekonomi
- [x] `ExchangeRate`
- [x] `EconomicIndicator`

### Newsletter
- [x] `NewsletterSubscriber`
- [x] `NewsletterCampaign`
- [x] `NewsletterDelivery`

### Media
- [x] `MediaKind.FILE`
- [x] `MediaAsset.downloadCount`

### Eksekusi
- [x] Migration Prisma
- [x] `prisma generate`
- [x] `tsc` bersih

## Gate

Migration sukses, type-check bersih, tabel lama tidak rusak.

Migration `20261209131720_news_intelligence` berhasil di-apply; tabel lama utuh. Gate lolos: `tsc --noEmit` bersih setelah `MarkdownMedia.kind` dilebarkan ke `IMAGE | VIDEO | FILE` dan FILE dirender sebagai kartu unduhan.

## Catatan

- Shadow database Supabase tidak bisa dipakai (`schema "extensions" does not exist`), jadi migration dibuat manual lewat `prisma migrate diff --from-config-datasource --to-schema`.
- Hasil diff memuat drift lama yang tidak terkait dan **sengaja tidak disertakan** di migration: `DROP INDEX "SearchChunk_searchVector_idx"`, `ALTER COLUMN "searchVector" DROP DEFAULT` (kolom ini sebenarnya **generated column** `GENERATED ALWAYS AS (...) STORED`, bukan default biasa), dan rename `SearchChunk_articleFormat_isPublished_idx`. Index/kolom generated tersebut masih ada di DB.
- Jangan jalankan `prisma migrate dev` tanpa meninjau diff: 3 drift lama itu akan ikut terdeteksi. Gunakan `prisma migrate deploy` untuk migration yang sudah disetujui.
- Sisa error `tsc` sudah diperbaiki: `MarkdownMedia` sekarang memuat `mimeType`/`byteSize`, kind `FILE` menghasilkan directive `media-file`, dan `article-content.tsx` merender kartu unduhan.

## File

`prisma/schema.prisma`, `prisma/migrations/20261209131720_news_intelligence/migration.sql`
