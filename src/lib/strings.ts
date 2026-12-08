// The complete set of reader-visible copy that is not part of an article.
//
// These literals are not "static content" in the product sense: they are the
// schema of the ContentString table and the disaster floor. Every value here is
// also seeded into the DB and can be edited there; a missing row, an empty
// value or a database outage falls back to this committed copy instead of
// rendering a blank heading.
//
// Deliberately excluded: aria-labels, role attributes and anything else that is
// an accessibility contract rather than editorial copy, plus the lexical
// fragments in src/lib/format.ts (pluralisation/abbreviation logic).

export const STRING_DEFAULTS = {
  "site.brand": "Aktualin",
  "site.tagline":
    "Aktualin hadir untuk menyajikan berita yang jelas, berimbang, dan tepercaya.",
  "site.copyright":
    "© {year} Aktualin Media. Seluruh materi di situs ini adalah konten contoh untuk keperluan pengembangan.",

  "seo.default.title": "Aktualin — Berita Terkini Indonesia dan Dunia",
  "seo.title.template": "%s — Aktualin",
  "seo.default.description":
    "Aktualin menyajikan berita terbaru seputar politik, dunia, olahraga, bisnis, teknologi, hiburan, budaya, dan gaya hidup.",
  "seo.site.name": "Aktualin",
  "seo.publisher.name": "Aktualin Media",
  "seo.publisher.logoUrl": "/logo.png",
  "seo.twitter.handle": "@aktualin",
  "seo.news.publicationName": "Aktualin",
  // Fallback social card (1.91:1) when a story has no cover or social image.
  "seo.defaultImageUrl": "/og-default.png",
  "seo.defaultKeywords":
    "berita, berita terkini, indonesia, dunia, politik, olahraga, bisnis, teknologi, hiburan",

  "nav.home": "Beranda",
  "nav.search": "Cari",
  "nav.searchPlaceholder": "Cari berita, topik, atau kata kunci…",
  "nav.allPrefix": "Semua",

  "section.mostRead": "Terpopuler",
  "section.readAlso": "Baca Juga",
  "section.featuredTopics": "Topik Pilihan",
  "section.relatedTopics": "Topik terkait",
  "section.share": "Bagikan",

  "badge.breaking": "Breaking",
  "badge.live": "Live",

  "footer.follow": "Ikuti Kami",

  "topic.eyebrow": "Topik",
  "topic.pageEyebrow": "Topik Aktualin",
  "topic.explorePrefix": "Jelajahi",
  "topic.index.eyebrow": "Jelajahi",
  "topic.index.title": "Topik",
  "topic.index.description": "Kumpulan liputan mendalam, terkurasi per isu.",
  "topic.index.metaDescription": "Jelajahi topik pilihan dan liputan mendalam Aktualin.",
  "topic.notFound": "Topik tidak ditemukan",

  "empty.category": "Belum ada artikel pada kategori ini.",
  "empty.topic": "Belum ada artikel pada topik ini.",
  "empty.topics": "Belum ada topik.",

  "search.title": "Pencarian",
  "search.description": "Cari berita dan artikel di Aktualin.",
  "search.prompt": "Masukkan kata kunci untuk mulai mencari.",
  "search.loading": "Memuat hasil…",
  "search.resultsSuffix": "hasil untuk",
  "search.noResults": "Tidak ada hasil untuk",
  "search.retry": "Coba kata kunci lain, atau periksa ejaannya.",

  "notFound.code": "404",
  "notFound.title": "Halaman tidak ditemukan",
  "notFound.body":
    "Maaf, halaman yang Anda cari mungkin sudah dipindahkan atau tidak tersedia.",
  "notFound.cta": "Kembali ke Beranda",

  "article.readMinutes": "menit baca",
  "article.views": "dibaca",
  "article.notFound": "Artikel tidak ditemukan",
  "article.videoTitle": "Video YouTube",
  "article.categoryNotFound": "Kategori tidak ditemukan",

  "pagination.prev": "Sebelumnya",
  "pagination.next": "Berikutnya",
  "pagination.summary": "Halaman {page} dari {total} · {count} artikel",
} as const;

export type StringKey = keyof typeof STRING_DEFAULTS;
export type Strings = Record<StringKey, string>;

// Dumb interpolation on purpose: {name} replacement only. Indonesian has no
// grammatical plural, so there is nothing an ICU formatter would buy us here.
export function t(
  strings: Strings,
  key: StringKey,
  vars?: Record<string, string | number>,
): string {
  const template = strings[key];
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match,
  );
}

// The group a key belongs to in the admin editor, derived from its prefix so
// the two can never drift.
export function stringGroup(key: StringKey): string {
  return key.split(".")[0];
}
