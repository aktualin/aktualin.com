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

const ANTI_FABRICATION_EN = [
  "Anti-fabrication rules (mandatory):",
  "1. Use only facts present in the candidate and sources below. Never add names, figures, dates, locations, quotes, or events that are not written there.",
  "2. Never invent quotes. If there is no verified quote, write that section as context or an official statement actually quoted by a source; if there is none at all, say the parties involved have not yet commented.",
  "3. Distinguish facts, claims by others, and analysis. Unverified claims must be labelled as claims.",
  "4. Never copy a source sentence verbatim; paraphrase in your own words while staying faithful to the meaning. Facts may be reported, the source's expression may not be reproduced.",
  "5. Where data is insufficient, state the uncertainty explicitly instead of guessing.",
  "6. Never infer the cause, intent, or fault of any party without support from the sources.",
].join("\n");

const ARTICLE_STRUCTURE_EN = [
  "Article structure (Markdown, no YAML front matter):",
  "- **Lead** (2–3 paragraphs): the most important event first — who, what, when, where, why, how.",
  "- **Background**: relevant context and prior events.",
  "- **Data**: figures, dates, and comparisons mentioned by the sources; name the source of the data.",
  "- **Verified quotes**: direct quotes only when present in a source, with full name and title.",
  "- **Impact**: consequences for the public, the relevant sector, and affected parties.",
  "- **Conclusion**: a summary with no author opinion.",
  "- **Sources**: a list of links to the sources used.",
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

function candidateBlock(candidate: PromptCandidate, language: "id" | "en" = "id"): string {
  const headline = candidate.editorialTitle?.trim() || candidate.title;
  if (language === "en") {
    const lines = [
      `Headline: ${headline}`,
      `Original candidate title: ${candidate.title}`,
      `Category: ${candidate.categorySlug ?? "general"}`,
      `Outlet: ${candidate.outletName ?? "unknown"}`,
      `Date: ${dateLabel(candidate.publishedAt)}`,
    ];
    if (candidate.topics?.length) lines.push(`Topics: ${candidate.topics.join(", ")}`);
    if (candidate.summary?.trim()) lines.push(`Summary: ${candidate.summary.trim()}`);
    if (candidate.url) lines.push(`Candidate URL: ${candidate.url}`);
    return lines.join("\n");
  }
  const lines = [
    `Judul: ${headline}`,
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
  languageOverride?: "id" | "en",
): BuiltPrompt {
  // The rewrite keeps the source language: Indonesian stories stay Indonesian,
  // English wire stories (BBC/CNN/Reuters/…) stay English. No wholesale
  // translation — the model only ever sees the ±1.500 char dossier, so it
  // cannot reproduce a source article; it paraphrases reported facts and
  // links/credits every outlet it used.
  const language = languageOverride ?? candidate.language ?? "id";

  if (language === "en") {
    const system = [
      "You are a news editor and writer for Aktualin, an online news outlet.",
      "Write the entire article in English, in neutral journalistic style: clear, concise, no advertising language, hyperbole, or author opinion.",
      "Keep sourcing language explicit (\"according to X\", \"X said\"); note parties that have not commented when relevant.",
      "",
      ANTI_FABRICATION_EN,
      "",
      ARTICLE_STRUCTURE_EN,
      "",
      "Output only the finished Markdown article, with no extra explanation.",
    ].join("\n");

    const user = [
      "Write one news article (in English) based on the candidate and sources below.",
      "",
      "## Candidate",
      candidateBlock(candidate, "en"),
      "",
      "## Sources (maximum ±1,500 characters total)",
      formatSources(sources),
      "",
      "Before writing, check that every important claim is supported by a source. Drop unsupported claims or mark them as unverified. End with a Sources section listing each outlet and URL used.",
    ].join("\n");

    return { system, user };
  }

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
    candidateBlock(candidate, "id"),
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
