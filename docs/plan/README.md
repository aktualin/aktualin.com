# Aktualin — Rencana Implementasi per Fase

Dokumen kerja mesin berita otonom Aktualin.com. Dibagi per fase agar progres mudah dilacak.

**Update terakhir:** 2026-12-09
**Status keseluruhan:** Fase 0–13 selesai secara teknis · tersisa operasional: top-up OpenRouter (pembayaran), perbaikan DNS SPF/DKIM, cek inbox email oleh pemilik mailbox

## Cara update

- `[x]` selesai/diverifikasi
- `[~]` sedang dikerjakan
- `[ ]` belum
- Setiap fase punya **Gate** yang harus lolos sebelum fase berikutnya.
- Saat menyelesaikan item, ubah checkbox di file fase terkait **dan** status di tabel ini.

## Status

| Fase | File | Status |
|---|---|---|
| 0 | [Audit & verifikasi](phase-00-audit.md) | ✅ Selesai |
| 1 | [Reset total konten](phase-01-reset.md) | ✅ Selesai |
| 2 | [Skema & migration](phase-02-schema.md) | ✅ Selesai |
| 3 | [Kategori, halaman, link, strings](phase-03-content.md) | ✅ Selesai |
| 4 | [Ingestion & kurasi](phase-04-ingest.md) | ✅ Selesai (900 kandidat, 166 multi-sumber) |
| 5 | [LLM gateway](phase-05-llm.md) | ✅ Selesai (kredit $0; free-route bypass + reasoning low) |
| 6 | [Generator artikel & gambar](phase-06-generate.md) | ✅ 18 draft semua ≥2 sumber (gaya-hidup dilengkapi Rumah123+CNN), cover 18/18 |
| 7 | [Ekonomi & dashboard](phase-07-economy.md) | ✅ Selesai (1281 kurs, dashboard+API+chart) |
| 8 | [Editor embed & download](phase-08-editor.md) | ✅ Selesai |
| 9 | [Footer & newsletter](phase-09-footer-newsletter.md) | ✅ Selesai (SPF/DKIM operasional) |
| 10 | [Share sosmed](phase-10-share.md) | ✅ Selesai |
| 11 | [Scheduler publikasi](phase-11-scheduler.md) | ✅ Selesai (CRON_SECRET prod + pg_net vault pending) |
| 12 | [Admin pendukung](phase-12-admin.md) | ✅ Selesai |
| 13 | [QA & go-live](phase-13-qa.md) | ✅ Deploy Vercel prod + smoke live; DNS SPF/DKIM perlu perbaikan panel domain |

## Keputusan final

| Topik | Keputusan |
|---|---|
| Mesin penulisan | `openai` SDK + `baseURL` OpenRouter; bisa switch Alibaba TokenPlan |
| Key LLM | Terenkripsi di DB, bisa ganti dari admin |
| Budget | Berhenti saat habis (`PAUSED_BUDGET`), resume setelah ganti key |
| Output AI | DRAFT dulu |
| Volume run pertama | 900 kandidat + 18 draft |
| Reset | Semua konten termasuk halaman, link, media + file, strings — **tanpa backup** |
| Dipertahankan | User/auth, env, bucket, extension `vector`/`pg_cron`, skema |
| Publikasi | Draft → verifikasi → `SCHEDULED` → pg_cron/pg_net → `PUBLISHED` |
| Newsletter | Single opt-in + welcome email, unsubscribe wajib |
| Footer | Gaya referensi, logo Aktualin, PT OPEN THINKING MACHINE, tanpa Karir |
| Share | Semua sosmed, ikon brand resmi |
| Editor | Rich text + embed HTML/JS/CSS sandbox + download file |

## Log progres

| Tanggal | Fase | Catatan |
|---|---|---|
| 2026-12-09 | 0 | Audit stack, DB, RSS, kurs, OpenRouter, SMTP, pg_cron, Openverse |
| 2026-12-09 | — | Keputusan user: reset tanpa backup DB |
| 2026-12-09 | 1 | Wipe selesai: 28 artikel, 11 kategori, 4 topik, 12 page, 45 media + 45 file, 48 string dihapus; 8 user tetap |
| 2026-12-09 | 2 | Migration `20261209131720_news_intelligence` applied: 12 tabel + 6 enum baru, `MediaKind.FILE`, kolom provenance Article; `tsc` bersih |
| 2026-12-09 | 3 | Seed konten: 9 kategori + 6 subkategori, 8 halaman, 20 link, 81 string; idempoten; `tsc` bersih |
| 2026-12-09 | 4 | Ingest RSS 82 feed → 5143 item → 4223 unik → 900 kandidat (100/kategori); `tsc` bersih |
| 2026-12-09 | 5 | AI gateway selesai: key terenkripsi, budget guard, resume, admin `/admin/ai`; uji `openrouter/free` 55 token/$0; `openrouter/auto` 402 karena kredit akun 0 |
| 2026-12-09 | 10 | Share sosmed: 11 ikon brand, rail sticky, native share IG/TikTok, copy link, dropdown ikon admin; `tsc` bersih |
| 2026-12-09 | 6 | 18 draft AI berhasil (16 multi-source + 2 gaya-hidup override). Kemudian gaya-hidup dilengkapi sumber ke-2 nyata (Rumah123, CNN Indonesia) → CROSS_CHECKED. Cover berlisensi 18/18. |
| 2026-12-09 | 7 | econ:sync 1281 kurs USD/IDR MARKET; dashboard + API + ::chart live. |
| 2026-12-09 | 8-9 | Embed sandbox + ::download FILE; footer + newsletter SMTP Zoho + unsubscribe. |
| 2026-12-09 | 11 | Scheduler live: CRON_SECRET prod terpasang; pg_cron */5 (SQL fallback + pg_net HTTP ke produksi, secret di cron_config RLS) terverifikasi 200 di net._http_response. Cron Vercel */5 dihapus (plan Hobby). |
| 2026-12-09 | 12 | Admin /admin/kandidat & /admin/ekonomi aktif. |
| 2026-12-09 | 13 | Deploy Vercel --prod sukses (https://www.aktualin.com); env prod dilengkapi; smoke Playwright desktop/mobile 200 tanpa overflow; email tes Zoho 250 diterima. Sisa: OpenRouter top-up oleh pengguna; DNS perlu 1 SPF + publish DKIM Zoho; React #418 intermiten di homepage. |
| 2026-12-09 | 13 | Perbaikan #418 homepage (active-nav digerbang mount) terverifikasi prod CLEAN 5/5; 18 draft diterbitkan via cron → 19 artikel live. Sitemap utama ISR ≤1 jam, news-sitemap lengkap. |
