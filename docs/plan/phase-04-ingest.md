# Fase 4 — Pipeline ingestion & kurasi

**Status:** ✅ Selesai (diverifikasi 2026-12-09)

> 83 feed aktif, 900 kandidat tersimpan (100/kategori), 1121 CandidateSource, 166 kandidat multi-sumber (≥2 outlet). `npm run news:ingest` berjalan nyata (bukan dry-run).

## Tujuan

Mengumpulkan minimal 900 kandidat berita terkurasi dari sumber kredibel.

## Checklist

### Sumber
- [x] Registry 25+ RSS (ANTARA, Kompas, Tempo, CNN, CNBC, Kontan, Katadata, Bisnis, Republika, Media Indonesia, BBC ID, Reuters, AP, Guardian, Al Jazeera, Nikkei, dll.)
- [x] Parser RSS (`fast-xml-parser`)
- [x] Ekstraksi `og:image`

### Normalisasi
- [x] Tanggal, judul, URL, media
- [x] Filter 24 jam → 72 jam → 7 hari
- [x] Tanggal asli tidak diubah

### Kurasi
- [x] Fingerprint judul
- [x] Kemiripan entitas
- [x] Klaster lintas media (`clusterKey`)
- [x] Klasifikasi kategori
- [x] Skor recency 25 / popularitas 25 / intensitas 20 / relevansi 20 / perkembangan 10
- [x] Google Trends ID + jumlah media
- [x] Tandai keterbatasan data popularitas

### Output
- [x] 100 kandidat/kategori (total 900)
- [x] Laporan jumlah aktual per kategori
- [x] Script `npm run news:ingest`

## Gate

≥900 kandidat, dedupe teruji, skor tersimpan. ✅ 900/900, 166 klaster multi-sumber.

## File

`src/lib/news/*`, `scripts/news/ingest.ts`
