# Fase 3 — Rebuild kategori, halaman, link, strings

**Status:** 🟡 Sebagian — data, tautan, dan string ✅ (2026-12-09); verifikasi visual menyusul di Fase 13

## Tujuan

Mengisi kembali struktur editorial dan copy situs setelah wipe.

## Checklist

### Kategori
- [x] Nasional
- [x] Ekonomi
- [x] Internasional
- [x] Teknologi
- [x] Bisnis
- [x] Olahraga
- [x] Hiburan
- [x] Gaya Hidup
- [x] Viral
- [x] Subkategori: olahraga (sepak-bola, bulu-tangkis), bisnis (pasar-modal, startup), ekonomi (pasar-valas, perbankan)

### Halaman statis
- [x] Tentang Kami
- [x] Redaksi
- [x] Pedoman Media Siber
- [x] Kebijakan Privasi
- [x] Syarat & Ketentuan
- [x] Kontak
- [x] FAQ
- [x] Iklan

### Link
- [x] `LinkGroup` FOOTER baru (tanpa Karir): Tentang (4), Layanan (3), Ketentuan (1)
- [x] SOCIAL: WhatsApp, Facebook, Instagram (ikon + `isExternal`)
- [x] SHARE: WhatsApp, Facebook, X, Telegram, LinkedIn, Threads, Email, Copy, Native

### Strings
- [x] Copy footer baru (11 key: `footer.getInTouch` s.d. `footer.rights`)
- [x] Copy newsletter (9 key: `newsletter.welcomeSubject` s.d. `newsletter.footerNote`)
- [x] Copy share (4 key: `share.copy`, `share.copied`, `share.native`, `share.emailSubject`)

### Verifikasi
- [~] Navigasi tampil — 9 kategori induk aktif berurutan 1–9; render visual dicek di Fase 13
- [x] Tidak ada tautan 404 — semua 8 href FOOTER cocok dengan slug `Page` berstatus `PUBLISHED`

## Gate

Kategori & halaman tampil, semua tautan valid. Data dan tautan sudah valid di
tingkat DB; pengecekan tampilan akhir dilakukan bersama QA di Fase 13.

## Hasil seed (`npm run seed:content`)

- `Category`: **15** baris = 9 induk + 6 anak.
  - Catatan: brief verifikasi menyebut “9 induk + 5 anak”, tetapi daftar
    subkategori eksplisit berisi 6 (2 olahraga, 2 bisnis, 2 ekonomi); daftar
    rinci diikuti.
- `Page`: **8** baris, semuanya `PUBLISHED` dan `contentText` terisi.
- `LinkGroup`: **6** (3 FOOTER, 1 SOCIAL, 1 SHARE, 1 UTILITY kosong).
- `LinkItem`: **20** (8 FOOTER, 3 SOCIAL, 9 SHARE, 0 UTILITY).
- `ContentString`: **81** baris.
- `Article`: **0**, `Topic`: **0**, `MediaAsset`: **0**, `User`: **8** (tidak berubah).
- Script idempoten: dijalankan dua kali, hitungan tetap sama.

## File

`prisma/seed/{categories,pages,links}.json`, `scripts/seed-content.ts`,
`src/lib/strings.ts`
