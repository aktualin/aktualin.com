import type { BuiltPrompt, PromptCandidate, PromptSource } from "./types";

// Source material is deliberately small: the model gets enough to ground the
// story without being able to copy an article wholesale (or blowing the token
// budget). The phase-05 contract caps source text at roughly 1.500 characters.
export const SOURCE_CHAR_BUDGET = 1500;

const ANTI_FABRICATION = [
  "Aturan anti-fabrikasi (wajib):",
  "1. Gunakan hanya fakta yang ada pada kandidat dan sumber di bawah. Jangan menambah nama, angka, tanggal, lokasi, kutipan, atau peristiwa yang tidak tertulis di sana.",
  "2. Jangan mengarang kutipan. Jika tidak ada kutipan terverifikasi, tulis bagian kutipan sebagai konteks atau pernyataan pejabat yang benar-benar dikutip sumber; bila tidak ada sama sekali, katakan bahwa pihak terkait belum memberikan komentar.",
  "3. Bedakan fakta, klaim pihak lain, dan analisis. Klaim yang belum terverifikasi harus disebut sebagai klaim.",
  "4. Jangan menyalin kalimat sumber secara utuh; parafrase dengan bahasa sendiri dan tetap setia pada makna.",
  "5. Bila data tidak cukup, tulis ketidakpastian itu secara eksplisit daripada menebak.",
  "6. Jangan menyimpulkan penyebab, niat, atau kesalahan pihak mana pun tanpa dukungan sumber.",
].join("\n");

const ARTICLE_STRUCTURE = [
  "Struktur artikel (Markdown, tanpa YAML front matter):",
  "- **Lead** (2–3 paragraf): peristiwa terpenting lebih dulu, siapa, apa, kapan, di mana, mengapa, bagaimana.",
  "- **Latar**: konteks dan peristiwa sebelumnya yang relevan.",
  "- **Data**: angka, tanggal, dan perbandingan yang disebut sumber; sebutkan sumber datanya.",
  "- **Kutipan terverifikasi**: kutipan langsung hanya bila ada di sumber, lengkap dengan nama dan jabatan.",
  "- **Dampak**: konsekuensi bagi publik, sektor terkait, dan pihak yang terpengaruh.",
  "- **Kesimpulan**: ringkasan tanpa opini penulis.",
  "- **Referensi**: daftar tautan sumber yang dipakai.",
].join("\n");

function dateLabel(value: PromptCandidate["publishedAt"]): string {
  if (!value) return "tidak diketahui";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "tidak diketahui";
  return date.toISOString().slice(0, 10);
}

function candidateBlock(candidate: PromptCandidate): string {
  const lines = [
    `Judul: ${candidate.editorialTitle?.trim() || candidate.title}`,
    `Kandidat asli: ${candidate.title}`,
    `Kategori: ${candidate.categorySlug ?? "umum"}`,
    `Media: ${candidate.outletName ?? "tidak diketahui"}`,
    `Tanggal: ${dateLabel(candidate.publishedAt)}`,
  ];
  if (candidate.topics?.length) lines.push(`Topik: ${candidate.topics.join(", ")}`);
  if (candidate.summary?.trim()) lines.push(`Ringkasan: ${candidate.summary.trim()}`);
  if (candidate.url) lines.push(`URL kandidat: ${candidate.url}`);
  return lines.join("\n");
}

/**
 * Build a compact source dossier. The total excerpt budget is shared across
 * sources so one long feed item cannot crowd out the rest.
 */
export function formatSources(
  sources: PromptSource[],
  budget = SOURCE_CHAR_BUDGET,
): string {
  if (sources.length === 0) {
    return "Tidak ada sumber tambahan. Jangan mengarang detail; gunakan hanya data kandidat.";
  }

  const perSource = Math.max(120, Math.floor(budget / sources.length));
  return sources
    .map((source, index) => {
      const excerpt = (source.excerpt ?? "").trim().replace(/\s+/g, " ");
      const clipped =
        excerpt.length > perSource
          ? `${excerpt.slice(0, perSource - 1)}…`
          : excerpt;
      const primary = source.isPrimary ? " (sumber utama)" : "";
      return [
        `Sumber ${index + 1}${primary}: ${source.outletName} — ${source.title}`,
        `URL: ${source.url}`,
        `Tanggal: ${dateLabel(source.publishedAt)}`,
        clipped ? `Kutipan sumber: ${clipped}` : "Kutipan sumber: (tidak tersedia)",
      ].join("\n");
    })
    .join("\n\n");
}

export function buildArticlePrompt(
  candidate: PromptCandidate,
  sources: PromptSource[],
): BuiltPrompt {
  const system = [
    "Kamu editor dan penulis berita untuk Aktualin, media daring Indonesia.",
    "Tulis dalam bahasa Indonesia jurnalistik yang baku, jelas, dan ringkas. Hindari bahasa iklan, hiperbola, dan opini penulis.",
    "Nada netral dan berimbang; sebutkan pihak yang belum/tidak memberi komentar bila relevan.",
    "",
    ANTI_FABRICATION,
    "",
    ARTICLE_STRUCTURE,
    "",
    "Keluarkan hanya artikel Markdown siap edit, tanpa penjelasan tambahan.",
  ].join("\n");

  const user = [
    "Tulis satu artikel berita berdasarkan kandidat dan sumber berikut.",
    "",
    "## Kandidat",
    candidateBlock(candidate),
    "",
    "## Sumber (maksimum ±1.500 karakter total)",
    formatSources(sources),
    "",
    "Sebelum menulis, periksa apakah setiap klaim penting didukung sumber. Jika ada klaim tanpa dukungan, hilangkan atau tandai sebagai belum terverifikasi.",
  ].join("\n");

  return { system, user };
}

/**
 * Cheap second pass: list claims that are not supported by the dossier. Kept
 * short so callers can run it with a small max_tokens.
 */
export function buildVerificationPrompt(
  candidate: PromptCandidate,
  sources: PromptSource[],
): BuiltPrompt {
  const system = [
    "Kamu pemeriksa fakta. Tugasmu hanya menilai dukungan sumber, bukan menulis ulang artikel.",
    "Jangan mengarang fakta atau kutipan. Jawab singkat dalam bahasa Indonesia.",
    "Format jawaban:",
    "Status: TERVERIFIKASI | PERLU CEK",
    "Klaim didukung: (maksimal 5 poin)",
    "Klaim tanpa dukungan: (maksimal 5 poin, atau 'tidak ada')",
    "Catatan: satu kalimat.",
  ].join("\n");

  const user = [
    "Periksa kandidat berikut terhadap sumbernya.",
    "",
    "## Kandidat",
    candidateBlock(candidate),
    "",
    "## Sumber (maksimum ±1.500 karakter total)",
    formatSources(sources),
  ].join("\n");

  return { system, user };
}
