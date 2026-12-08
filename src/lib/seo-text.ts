// Pure, dependency-free text helpers shared by the server (metadata/JSON-LD)
// and the admin editor (live SEO preview + "generate keywords"). No Prisma,
// no Next imports — safe to bundle on the client.

// Indonesian and English function words. Keywords built from these are noise:
// "yang", "untuk", "dengan" describe grammar, not the story.
const STOPWORDS = new Set([
  "ada", "adalah", "agar", "akan", "aku", "anda", "antara", "apa", "apabila", "atas",
  "atau", "bagaimana", "bagi", "bahwa", "banyak", "baru", "beberapa", "begitu", "belum",
  "bisa", "bukan", "dalam", "dan", "dapat", "dari", "daripada", "dengan", "di", "dia",
  "diri", "dirinya", "dua", "hal", "harus", "hanya", "hari", "ia", "ini", "itu", "jadi",
  "jika", "juga", "kala", "kalau", "kami", "kamu", "karena", "ke", "kembali", "kepada",
  "kini", "kita", "lagi", "lain", "lalu", "lebih", "masih", "mau", "mereka", "merupakan",
  "mungkin", "namun", "oleh", "pada", "para", "per", "pun", "saat", "saja", "sama",
  "sangat", "satu", "saya", "sebagai", "sebelum", "secara", "sedang", "sehingga",
  "sejak", "sekali", "sekarang", "selama", "semua", "sendiri", "seperti", "serta",
  "sesuai", "setelah", "setiap", "sini", "sudah", "supaya", "tahun", "tapi", "telah",
  "tentang", "terhadap", "tersebut", "terus", "tidak", "tiga", "untuk", "yaitu", "yang",
  // English, for wire copy and quoted headlines.
  "about", "after", "against", "also", "among", "and", "are", "because", "been", "before",
  "being", "between", "both", "but", "can", "could", "did", "does", "during", "each",
  "for", "from", "had", "has", "have", "her", "here", "him", "his", "how", "into", "its",
  "just", "more", "most", "new", "not", "now", "off", "one", "only", "other", "our",
  "out", "over", "said", "says", "she", "should", "some", "such", "than", "that", "the",
  "their", "them", "then", "there", "these", "they", "this", "those", "through", "too",
  "under", "until", "very", "was", "were", "what", "when", "where", "which", "while",
  "who", "will", "with", "would", "you", "your",
  // Newsroom copy that names a beat, not a topic.
  "aktualin", "berita", "kabar", "liputan", "media", "terbaru", "terdepan", "terkini",
  "terlapor", "terupdate", "terverifikasi",
]);

export const SEO_LIMITS = {
  title: 60,
  description: 160,
  keyword: 48,
  keywords: 12,
} as const;

function clean(value: string): string {
  return value
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[-–—,;:.!?"'“”‘’]+|[-–—,;:.!?"'“”‘’]+$/g, "")
    .trim();
}

function words(value: string): string[] {
  return clean(value)
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length >= 3);
}

/**
 * Cut on a word boundary so meta descriptions never end mid-word. Adds an
 * ellipsis only when something was actually dropped.
 */
export function truncateText(value: string, max = SEO_LIMITS.description): string {
  const text = clean(value);
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const boundary = cut.lastIndexOf(" ");
  const body = boundary > max * 0.6 ? cut.slice(0, boundary) : cut;
  return `${body.replace(/[\s,;:.!?-]+$/, "")}…`;
}

/** Parse the editor's comma-separated keyword field into a clean list. */
export function parseKeywords(value: string | null | undefined): string[] {
  const seen = new Set<string>();
  const out: string[] = [];

  for (const raw of (value ?? "").split(/[,;\n]/)) {
    const keyword = clean(raw).slice(0, SEO_LIMITS.keyword);
    const key = keyword.toLowerCase();
    if (!keyword || seen.has(key)) continue;
    seen.add(key);
    out.push(keyword);
  }

  return out;
}

/**
 * Derive a keyword list from what the story actually contains. Topics and the
 * section are editor-assigned, so they lead; the headline follows; body words
 * are ranked by frequency last.
 */
export function deriveKeywords({
  title,
  summary,
  category,
  topics = [],
  content = "",
  limit = SEO_LIMITS.keywords,
}: {
  title: string;
  summary?: string | null;
  category?: string | null;
  topics?: string[];
  content?: string | null;
  limit?: number;
}): string[] {
  const out: string[] = [];
  const seen = new Set<string>();

  const push = (raw: string) => {
    const keyword = clean(raw).slice(0, SEO_LIMITS.keyword);
    const key = keyword.toLowerCase();
    if (out.length >= limit) return;
    if (keyword.length < 3 || seen.has(key) || STOPWORDS.has(key)) return;
    seen.add(key);
    out.push(keyword);
  };

  for (const topic of topics) push(topic);
  if (category) push(category);

  const titleWords = words(title);
  for (const word of titleWords) push(word);

  // Two-word phrases from the headline carry intent ("pemilu 2029") that
  // single words lose, but only when neither half is filler.
  for (let index = 0; index < titleWords.length - 1; index += 1) {
    const left = titleWords[index];
    const right = titleWords[index + 1];
    if (!STOPWORDS.has(left) && !STOPWORDS.has(right)) push(`${left} ${right}`);
  }

  const scored = new Map<string, { label: string; score: number; order: number }>();
  const tally = (text: string, weight: number) => {
    for (const word of words(text)) {
      if (STOPWORDS.has(word)) continue;
      const entry = scored.get(word);
      if (entry) entry.score += weight;
      else scored.set(word, { label: word, score: weight, order: scored.size });
    }
  };
  tally(summary ?? "", 2);
  tally(content ?? "", 1);

  const ranked = [...scored.values()]
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .map((entry) => entry.label);

  for (const word of ranked) push(word);

  return out;
}
