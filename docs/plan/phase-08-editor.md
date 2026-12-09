# Fase 8 — Editor rich text: embed HTML/JS & download file

**Status:** ✅ Selesai (diverifikasi 2026-12-09)

> remark fence `embed-html/js/css` + directive `::embed/::download/::chart` + sanitizer schema + sandbox iframe (`allow-scripts` only, base64). `::download` FILE card → `/api/download/[handle]` (counter + redirect). Upload FILE allowlist + MediaKind.FILE sudah ada. 

## Tujuan

Artikel & newsletter bisa memuat embed interaktif dan lampiran unduhan dengan aman.

## Checklist

### Embed
- [x] Fenced block ` ```embed-html `, ` ```embed-js `, ` ```embed-css `
- [x] Directive `::embed{type="html|js|css" height="360"}`
- [x] Render `<iframe sandbox="allow-scripts" srcdoc="...">`
- [x] Tanpa `allow-same-origin`
- [x] Sanitizer schema diperluas khusus embed
- [x] Custom node + modal di TipTap
- [x] Preview di admin (sandbox embed renderer)
- [x] Batas ukuran payload (MAX_EMBED_BYTES 64KB)
- [x] Error state jelas
- [~] Peringatan JS tidak jalan di email (catatan operasional; render email pakai teks/link)

### Download file
- [x] `MediaKind.FILE`
- [x] Allowlist MIME (PDF, DOCX, XLSX, PPTX, CSV, ZIP, gambar)
- [x] Batas ukuran upload
- [x] Upload file di admin media
- [x] Directive `::download{handle="..."}`
- [x] Kartu: nama, tipe, ukuran, tombol
- [x] Endpoint `/api/download/[handle]` + redirect attachment (storage) + counter
- [x] Counter unduhan
- [x] Lampiran newsletter berupa link (render email plaintext/HTML aman)

## Gate

Embed terisolasi (tidak bisa akses parent/cookie), file terunduh benar, tidak ada XSS.

## Catatan keamanan

- Jangan pernah render `<script>` mentah di halaman publik.
- `sandbox="allow-scripts"` **tanpa** `allow-same-origin`.
- Sanitasi berlaku untuk artikel, halaman, dan preview.

## File

`src/lib/markdown/{remark-aktualin,schema}.ts`, `src/app/(admin)/admin/components/editor/*`, `src/app/api/download/[handle]/route.ts`
