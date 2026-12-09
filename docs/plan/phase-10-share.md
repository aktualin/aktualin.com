# Fase 10 — Share ke semua sosmed

**Status:** ✅ Selesai

## Tujuan

Setiap artikel bisa dibagikan ke semua platform dengan ikon brand resmi.

## Checklist

- [x] `social-icons.tsx` (SVG brand resmi)
- [x] Warna brand per ikon
- [x] URL share dihitung di server (canonical)
- [x] WhatsApp
- [x] Facebook
- [x] X
- [x] Telegram
- [x] LinkedIn
- [x] Threads
- [x] Email
- [x] Copy link + feedback
- [x] Native share (Instagram/TikTok)
- [x] `ShareRow` ikon + label
- [x] Rail sticky desktop, sembunyi mobile
- [x] `aria-label`, focus ring, tooltip
- [x] OG/Twitter card pakai cover
- [x] Admin: dropdown ikon + preview

## Gate

Semua tombol membuka intent benar, mobile rapi.

## Catatan

Instagram & TikTok tidak punya web share intent resmi → native share + fallback salin caption.

- Ikon brand diambil dari Simple Icons (CC0) dan di-inline; utilitas (mail, copy, link, share) digambar dengan stroke. Semua memakai `currentColor`.
- Warna brand dipasang sebagai kelas teks di tombol: WhatsApp `#25D366`, Facebook `#1877F2`, X/Threads/TikTok `#000`, Telegram `#26A5E4`, LinkedIn `#0A66C2`. Instagram memakai badge gradient resmi dengan glyph putih; Email/Copy/Share netral.
- `pageUrl` dihitung di server dari `NEXT_PUBLIC_SITE_URL` + `/artikel/${slug}` (fallback `https://aktualin.com`), lalu diteruskan ke `ShareRow` dan `ShareRail`. Tidak ada lagi ketergantungan pada `window.location` saat render awal.
- Copy memakai Clipboard API dengan fallback `execCommand`, feedback "Tautan disalin" selama 2 detik.
- Native share: `navigator.share` bila tersedia. Jika tidak (atau ditolak selain AbortError): Instagram/TikTok menyalin caption `judul + URL` lalu membuka `https://instagram.com` / `https://tiktok.com`; tombol Bagikan biasa menyalin URL.
- Rail hanya tampil di `lg` ke atas, ikon saja dengan `aria-label`/`title`, target sentuh 40px (`h-10 w-10`).
- Admin SHARE memakai `<select>` berisi key ikon yang didukung + preview kecil; nilai tersimpan tetap string key (`whatsapp`, `facebook`, `x`, …). Nilai lama yang tidak dikenal tetap dipertahankan sebagai opsi "(lama)".
- OG/Twitter card sudah memakai cover lewat `selectShareImage` di `src/lib/seo.ts` (tidak diubah di fase ini).

## File

`src/components/icons/social-icons.tsx`, `src/app/components/{share-row,share-rail}.tsx`, `src/app/(site)/artikel/[slug]/page.tsx`, `src/app/(admin)/admin/links/links-editor.tsx`
