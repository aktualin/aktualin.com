# Fase 7 — Ekonomi intelligence & dashboard

**Status:** ✅ Selesai (diverifikasi 2026-12-09)

> 1281 baris ExchangeRate USD/IDR (MARKET, Frankfurter + open.er-api) tersinkron. `/ekonomi/dashboard` & `/api/v1/economy` 200 (smoke). `::chart` directive dirender (Recharts, tooltip/label/sumber, empty state "Data grafik belum tersedia"). Indikator resmi manual diisi via /admin/ekonomi (belum ada seed angka resmi; kartu menampilkan "data belum tersedia" jujur).

## Tujuan

Menyajikan data ekonomi Indonesia dengan sumber resmi dan chart yang jujur.

## Checklist

### Data
- [x] Script `npm run econ:sync`
- [x] Kurs USD/IDR harian (Frankfurter + open.er-api)
- [x] Histori 1–5 tahun (1281 row tersinkron)
- [x] Indikator resmi bertanggal + URL sumber (CRUD /admin/ekonomi; tanpa angka karangan)
- [x] Bedakan jenis kurs (rateType MARKET disimpan + ditampilkan)

### Halaman
- [x] `/ekonomi/dashboard`
- [x] Grafik 7/30/90 hari, 1 tahun, 5 tahun
- [x] Kartu indikator: kurs, inflasi, BI Rate, The Fed, cadangan devisa, PDB, IHSG, emas, minyak (data-kosong jujur)
- [x] Blok analisis 7 pertanyaan
- [x] API `/api/v1/economy`

### Chart artikel
- [x] Directive `::chart`
- [x] Label sumbu, satuan, tanggal, sumber
- [x] Tooltip, responsif
- [x] Data kosong → "data belum tersedia"

## Gate

Angka cocok dengan sumber, chart responsif, tidak ada chart palsu. ✅

## File

`src/lib/economy/*`, `src/app/(site)/ekonomi/dashboard/*`, `src/app/api/v1/economy/route.ts`
