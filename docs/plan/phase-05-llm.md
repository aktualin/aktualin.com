# Fase 5 — LLM gateway

**Status:** 🟡 Sebagian — gateway siap & uji koneksi lulus; artikel uji penuh menunggu Fase 6

## Tujuan

Menghubungkan aplikasi ke OpenRouter/Alibaba TokenPlan dengan kontrol biaya dan resume.

## Checklist

- [x] Install `openai`
- [x] `src/lib/ai/client.ts` (DB → env fallback)
- [x] Enkripsi key AES-256-GCM
- [x] `AiProvider` CRUD
- [x] Budget guard sebelum tiap panggilan
- [x] Cek saldo OpenRouter `/key`
- [x] Status `PAUSED_BUDGET` + resume
- [x] Prompt template artikel
- [x] Tanpa streaming
- [x] `max_tokens` dibatasi
- [x] Sumber dipotong ±1.500 karakter
- [x] Log `AiUsage`
- [x] Uji 1 panggilan
- [x] Uji stop saat budget habis

## Gate

1 artikel uji jadi, budget guard terbukti, resume tidak mengulang artikel.

- [x] Budget guard terbukti (run berhenti `PAUSED_BUDGET`, resume mengembalikan `RUNNING`)
- [ ] 1 artikel uji jadi — dikerjakan di Fase 6 (`news:generate`)

## File

`src/lib/ai/{crypto,provider,client,prompts,usage,types}.ts`, `scripts/ai/check.ts`, `src/app/(admin)/admin/ai/*`

## Catatan implementasi

- Kunci API disimpan `iv:tag:cipher` (base64) dengan AES-256-GCM; kunci turunan
  `scrypt(JWT_SECRET, salt aplikasi)`. Plaintext tidak pernah dicetak/di-log.
- Provider aktif di-resolve dari DB; bila tabel kosong, dibuat dari
  `LLM_API_KEY`/`LLM_BASE_URL`/`LLM_MODEL` dengan budget default USD 10.
- Guard berjalan sebelum request: `spentUsd + estimasi < budgetUsd`, lalu saldo
  live OpenRouter `GET /api/v1/key`. Kegagalan memicu `BudgetExhaustedError` dan
  run `PAUSED_BUDGET`.
- Biaya diambil dari `usage.cost` OpenRouter; bila tidak ada, diestimasi
  konservatif USD 10/1 juta token dan ditandai pada run.
- Uji koneksi `npx tsx scripts/ai/check.ts`: 55–67 token, biaya USD 0,000000
  (model gratis `openrouter/free`; akun belum punya kredit untuk
  `openrouter/auto`).
