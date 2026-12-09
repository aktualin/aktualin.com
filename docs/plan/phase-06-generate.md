# Fase 6 — Generator artikel & gambar

**Status:** ✅ Selesai (diverifikasi 2026-12-09)

> 18 draft AI (2/kategori×9, semua DRAFT). 16 lolos gate ≥2 sumber sejak awal. 2 draft `gaya-hidup` awalnya single-source (`--allow-single-source`, NEEDS_REVIEW); kemudian dipasangkan sumber independen nyata — Rumah123 (plafon kamar tidur) & CNN Indonesia (wisata gratis Bandung) — sebagai `ArticleSource`+`CandidateSource`, verifikasi kini `CROSS_CHECKED` dengan 2 outlet. Cover berlisensi **18/18** terpasang (Openverse/Commons → Supabase Storage); 7 yang awalnya generik diganti via `npm run news:images -- --slug <s> --query <q> --force`. Model: **SOCA Cloud LLM `qwen3.8-27b`** via OpenAI SDK (`LLM_*` di `.env`, provider aktif di DB; OpenRouter dinonaktifkan). Timeout gateway dinaikkan 60→300 dtk (model reasoning ±124 dtk/artikel). Draft SOCA pertama terverifikasi (`harga-emas-perhiasan-...`, gate OK; model jujur menyatakan sumber hanya berisi judul — tidak ada angka karangan). Fallback `openrouter/free` di admin kandidat dihapus.

## Tujuan

Menghasilkan 18 artikel draft berkualitas dari kandidat terverifikasi.

## Checklist

### Artikel
- [x] Script `npm run news:generate` (+ `--candidate-ids` / `--allow-single-source`)
- [x] 2 draft per kategori (18 total; 2 gaya-hidup via override single-source NEEDS_REVIEW)
- [x] Minimal 2 sumber independen (gate code) — 18/18 memenuhi (2 gaya-hidup dilengkapi sumber ke-2 nyata: Rumah123, CNN Indonesia)
- [x] Atribusi jelas (`ArticleSource` + referensi di body)
- [x] Tanpa kutipan/angka fiktif (anti-fabrication prompt + sumber dibatasi)
- [x] Markdown lengkap (lead, latar, data, dampak, kesimpulan, referensi)
- [x] SEO title/description/keywords
- [x] Simpan `ArticleSource`
- [x] Status `DRAFT`
- [x] `aiAssisted = true`

### Gambar
- [x] Openverse/Wikimedia
- [x] Unduh → upload Supabase
- [x] Alt text, caption, credit, lisensi
- [x] Script `npm run news:images` (fallback query + kandidat unduh berganda)
- [x] 18/18 draft punya cover (7 diganti query spesifik --slug/--query; beberapa masih generik-tematik — editor bisa mengganti di /admin/media)

## Gate

18 draft lengkap, semua punya sumber & cover berlisensi. ✅

## File

`scripts/news/{generate,images}.ts`, `src/lib/markdown/*`
