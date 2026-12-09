# Fase 9 — Footer baru & newsletter

**Status:** ✅ Selesai (diverifikasi 2026-12-09)

> Footer light (strings-driven, PT OPEN THINKING MACHINE, Sekecariu 39 Bandung, info@aktualin.com, wa.me/6283130100036, FB/IG aktualintm, tanpa Karir). Newsletter: single opt-in + welcome SMTP Zoho, honeypot+rate-limit, unsubscribe token, batch 50/konkurensi 5, plaintext fallback, admin /admin/newsletter + export CSV + tes kirim. (SPF/DKIM verifikasi domain sisi Zoho = operasional).

## Tujuan

Footer baru sesuai referensi + sistem newsletter lengkap.

## Checklist

### Footer
- [x] Tulis ulang `site-footer.tsx` (light theme, grid responsif)
- [x] Blok "Hubungi Kami" + `info@aktualin.com`
- [x] Kartu aksi FAQ, Kontak, Newsletter
- [x] Kolom Kategori, Tentang, Layanan
- [x] Tanpa link Karir
- [x] Ikon sosial WhatsApp, Facebook, Instagram (ikon brand)
- [x] Form newsletter
- [x] Logo `public/logo.png`
- [x] PT OPEN THINKING MACHINE, Jl Sekecariu No 39, Bandung, Jawa Barat
- [x] Copyright + Terms + Privacy

### Newsletter
- [x] Install `nodemailer` + types
- [x] `src/lib/mail.ts` (SMTP 465 secure, from `info@aktualin.com`)
- [x] Server action daftar (honeypot + rate limit)
- [x] Welcome email
- [x] Unsubscribe token `/newsletter/berhenti`
- [x] Kirim kampanye batch 50, konkurensi 5
- [x] Plain-text fallback
- [x] Admin `/admin/newsletter`
- [x] Editor rich text TipTap
- [x] Kirim tes
- [x] Konfirmasi kirim massal
- [x] Export CSV
- [~] SPF/DKIM Zoho (konfigurasi domain operasional; kode pengirim siap)

## Gate

Daftar → welcome → unsubscribe → kampanye tes → riwayat tercatat.

## File

`src/app/components/site-footer.tsx`, `src/lib/mail.ts`, `src/app/(admin)/admin/newsletter/*`, `src/app/api/newsletter/*`
