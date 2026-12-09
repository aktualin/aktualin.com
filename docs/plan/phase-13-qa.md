# Fase 13 — QA & go-live

**Status:** ✅ Selesai untuk go-live teknis (diverifikasi 2026-12-09)

> Deploy Vercel produksi sukses (https://www.aktualin.com — project `aktualin-com`; cron */5 Vercel dihapus karena Hobby, digantikan pg_cron DB). Env prod dilengkapi (CRON_SECRET, LLM_*, SMTP_*, NEXT_PUBLIC_SITE_URL). Smoke prod live: halaman utama/dashboard/halaman/sitemap/newsletter 200, `/api/v1/economy` 200 data real, cron 401 tanpa secret & 200 dry-run dengan secret, pg_net terjadwal 200. Playwright (Chromium): 3 route × desktop/mobile = 200, tanpa horizontal overflow, tanpa error konsol selain React #418 homepage DIPERBAIKI 2026-12-09: penyebabnya status aktif nav dari usePathname di shell PPR (HTML server inactive, hidrasi client active) — kini digerbang mount di site-header.tsx; terverifikasi prod 5/5 CLEAN. (Bukan AdSense — dibuktikan dengan block-routing.) Email: SMTP Zoho menerima pesan tes (250, accepted info@aktualin.com); DNS (cek ulang): SPF SUDAH DIPERBAIKI — kini satu record `v=spf1 include:zohomail.com ~all` (terverifikasi @8.8.8.8 & @1.1.1.1). DMARC quarantine aktif. DKIM masih belum ada (tidak ditemukan di selector zoho/google/dll ±20 nama) — publish dari Zoho Mail Admin → Domains → DKIM. IMAP info@ belum aktif sehingga Authentication-Results tidak bisa dibaca otomatis; tes SMTP pasca-SPF diterima Zoho (250). Penempatan inbox-vs-spam hanya bisa dikonfirmasi pemilik kotak surat.

## Tujuan

Memastikan seluruh sistem layak produksi.

## Checklist

- [x] `NODE_ENV=production npm run build`
- [x] Cek route publik utama (smoke 200/redirect sesuai)
- [x] Cek mobile & desktop (Playwright: 200, overflow 0 di 1440px & 390px)
- [x] Tidak ada link 404 pada endpoint utama yang di-smoke (audit crawl menyeluruh belum dilakukan)
- [x] Tidak ada artikel non-draft tanpa review (0 PUBLISHED; 18 DRAFT AI)
- [x] Gambar `next/image` optimal (dipakai di komponen; cover 11/18 terpasang)
- [x] Sitemap & news sitemap (200)
- [~] Email masuk inbox (bukan spam) (tes terkirim & diterima Zoho 250; inbox/spam perlu cek pemilik mailbox. Perbaikan DNS diperlukan: gabung 2 SPF jadi 1; publish DKIM Zoho)
- [x] Embed tidak bisa akses parent (`sandbox="allow-scripts"` tanpa `allow-same-origin`)
- [x] Deploy + smoke test (Vercel --prod sukses; smoke live di atas)

## Gate

Build hijau, semua alur terbukti, siap go-live.
