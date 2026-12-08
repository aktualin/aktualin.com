import "dotenv/config";
import { readFileSync } from "node:fs";
import path from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { createClient } from "@supabase/supabase-js";
import { PrismaClient } from "../src/generated/prisma/client";
import { markdownToPlainText } from "../src/lib/markdown/plain-text";
import { STRING_DEFAULTS, stringGroup } from "../src/lib/strings";
import {
  AVATARS,
  CREDITS,
  TOPIC_HEROES,
  imageAlt,
  imageHandle,
} from "./seed-images";

// Sample newsroom data. Every person quoted here is fictional and the stories
// are placeholders for layout work, not reports about real events.

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

// Seeding is destructive and creates the demo accounts in Supabase Auth too, so
// they can actually sign in. This password is for local/demo data only.
const SEED_PASSWORD = process.env.SEED_USER_PASSWORD ?? "aktualin-dev-2026";

function supabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not set");
  }
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function deleteAllAuthUsers() {
  const supabase = supabaseAdmin();
  for (;;) {
    const { data, error } = await supabase.auth.admin.listUsers({ page: 1, perPage: 200 });
    if (error) throw error;
    if (data.users.length === 0) break;
    for (const user of data.users) {
      await supabase.auth.admin.deleteUser(user.id).catch(() => null);
    }
  }
}

// Written by scripts/migrate-seed-images-to-r2.ts and committed, so re-seeding
// never re-downloads anything or touches the bucket.
interface MediaManifestEntry {
  handle: string;
  kind: "IMAGE" | "VIDEO";
  storageKey: string;
  url: string;
  mimeType: string;
  byteSize: number;
  width: number;
  height: number;
  alt: string;
  caption?: string;
  credit?: string;
  posterUrl?: string;
  durationMs?: number;
}

const MANIFEST = JSON.parse(
  readFileSync(path.join(process.cwd(), "prisma", "media-manifest.json"), "utf8"),
) as MediaManifestEntry[];

const users = [
  {
    email: "redaksi@aktualin.com",
    name: "Nadia Pramesti",
    title: "Pemimpin Redaksi",
    bio: "Mengawal kebijakan editorial Aktualin dan memimpin tim liputan harian.",
    avatarUrl: "https://i.pravatar.cc/160?img=45",
    role: "ADMIN" as const,
  },
  {
    email: "rani@aktualin.com",
    name: "Rani Wijaya",
    title: "Koresponden Politik",
    bio: "Meliput kebijakan publik, parlemen, dan pemerintahan daerah sejak 2016.",
    avatarUrl: "https://i.pravatar.cc/160?img=47",
    role: "WRITER" as const,
  },
  {
    email: "bagus@aktualin.com",
    name: "Bagus Prakoso",
    title: "Jurnalis Olahraga",
    bio: "Mengikuti kompetisi sepak bola nasional dan cabang olahraga prestasi.",
    avatarUrl: "https://i.pravatar.cc/160?img=12",
    role: "WRITER" as const,
  },
  {
    email: "dewi@aktualin.com",
    name: "Dewi Anggraini",
    title: "Reporter Ekonomi",
    bio: "Menulis tentang pasar modal, perdagangan, dan usaha kecil.",
    avatarUrl: "https://i.pravatar.cc/160?img=32",
    role: "WRITER" as const,
  },
  {
    email: "fajar@aktualin.com",
    name: "Fajar Nugroho",
    title: "Editor Teknologi",
    bio: "Mengulas produk digital, kebijakan data, dan riset kecerdasan buatan.",
    avatarUrl: "https://i.pravatar.cc/160?img=15",
    role: "REVIEWER" as const,
  },
  {
    email: "sinta@aktualin.com",
    name: "Sinta Melati",
    title: "Kontributor Budaya",
    bio: "Menulis tentang seni pertunjukan, sastra, dan kehidupan kota.",
    avatarUrl: "https://i.pravatar.cc/160?img=20",
    role: "REVIEWER" as const,
  },
];

const categories = [
  { slug: "berita", name: "Berita", description: "Berita utama dan peristiwa terbaru dari seluruh Indonesia.", order: 1 },
  { slug: "dunia", name: "Dunia", description: "Perkembangan terkini dari berbagai belahan dunia.", order: 2 },
  { slug: "olahraga", name: "Olahraga", description: "Sepak bola, bulu tangkis, dan cabang olahraga lainnya.", order: 3 },
  { slug: "bisnis", name: "Bisnis", description: "Ekonomi, pasar modal, dan dunia usaha.", order: 4 },
  { slug: "teknologi", name: "Teknologi", description: "Inovasi, gawai, dan kebijakan digital.", order: 5 },
  { slug: "hiburan", name: "Hiburan", description: "Musik, film, dan panggung pertunjukan.", order: 6 },
  { slug: "budaya", name: "Budaya", description: "Seni, tradisi, dan kehidupan masyarakat.", order: 7 },
  { slug: "gaya-hidup", name: "Gaya Hidup", description: "Kesehatan, kuliner, perjalanan, dan tren hidup.", order: 8 },
];

const childCategories = [
  { slug: "sepak-bola", name: "Sepak Bola", description: "Liga domestik dan tim nasional.", order: 1, parentSlug: "olahraga" },
  { slug: "bulu-tangkis", name: "Bulu Tangkis", description: "Turnamen dan pebulutangkis Indonesia.", order: 2, parentSlug: "olahraga" },
  { slug: "pasar-modal", name: "Pasar Modal", description: "Indeks, saham, dan obligasi.", order: 1, parentSlug: "bisnis" },
];

const topics = [
  {
    slug: "masa-depan",
    name: "Masa Depan",
    tagline: "Gagasan yang membentuk dekade berikutnya",
    description:
      "Laporan mendalam tentang sains, teknologi, dan gagasan yang sedang mengubah cara kita bekerja, bergerak, dan hidup bersama.",
    accentColor: "#0f766e",
    isFeatured: true,
    order: 1,
  },
  {
    slug: "bumi-dan-iklim",
    name: "Bumi & Iklim",
    tagline: "Planet yang berubah, pilihan yang mendesak",
    description:
      "Liputan krisis iklim, transisi energi, dan upaya menjaga keanekaragaman hayati di Nusantara serta dunia.",
    accentColor: "#15803d",
    isFeatured: true,
    order: 2,
  },
  {
    slug: "kesehatan",
    name: "Kesehatan",
    tagline: "Tubuh, pikiran, dan ilmu di baliknya",
    description:
      "Panduan berbasis bukti seputar kesehatan fisik dan mental, beserta kebijakan layanan kesehatan yang memengaruhinya.",
    accentColor: "#b45309",
    isFeatured: false,
    order: 3,
  },
  {
    slug: "jelajah",
    name: "Jelajah",
    tagline: "Perjalanan, tempat, dan orang-orangnya",
    description:
      "Kisah perjalanan dari pelosok Nusantara hingga kota besar dunia, lengkap dengan budaya dan kulinernya.",
    accentColor: "#1d4ed8",
    isFeatured: true,
    order: 4,
  },
];

// Link sets rendered by the footer, the masthead and the article share row.
// hrefs may contain {url} and {title} placeholders (filled in by the client on
// click); "copy" copies the current URL.
const LINK_GROUPS = [
  {
    placement: "FOOTER" as const,
    heading: "Tentang Aktualin",
    order: 1,
    items: [
      { label: "Tentang Kami", href: "/" },
      { label: "Redaksi", href: "/" },
      { label: "Pedoman Media Siber", href: "/" },
      { label: "Karier", href: "/" },
    ],
  },
  {
    placement: "FOOTER" as const,
    heading: "Bantuan",
    order: 2,
    items: [
      { label: "Kontak", href: "/" },
      { label: "Kirim Tip Berita", href: "/" },
      { label: "Pasang Iklan", href: "/" },
      { label: "Berlangganan", href: "/" },
    ],
  },
  {
    placement: "FOOTER" as const,
    heading: "Ketentuan",
    order: 3,
    items: [
      { label: "Kebijakan Privasi", href: "/" },
      { label: "Syarat & Ketentuan", href: "/" },
      { label: "Kebijakan Kuki", href: "/" },
      { label: "Hak Jawab", href: "/" },
    ],
  },
  {
    placement: "SOCIAL" as const,
    heading: null,
    order: 1,
    items: [
      { label: "Facebook", href: "https://www.facebook.com", icon: "facebook", isExternal: true },
      { label: "X", href: "https://x.com", icon: "x", isExternal: true },
      { label: "Instagram", href: "https://www.instagram.com", icon: "instagram", isExternal: true },
      { label: "YouTube", href: "https://www.youtube.com", icon: "youtube", isExternal: true },
      { label: "WhatsApp", href: "https://wa.me", icon: "whatsapp", isExternal: true },
    ],
  },
  {
    placement: "UTILITY" as const,
    heading: null,
    order: 1,
    items: [{ label: "Topik", href: "/topik" }],
  },
  {
    placement: "SHARE" as const,
    heading: null,
    order: 1,
    items: [
      {
        label: "Facebook",
        href: "https://www.facebook.com/sharer/sharer.php?u={url}",
        icon: "facebook",
        isExternal: true,
      },
      {
        label: "X",
        href: "https://twitter.com/intent/tweet?url={url}&text={title}",
        icon: "x",
        isExternal: true,
      },
      {
        label: "WhatsApp",
        href: "https://wa.me/?text={title}%20{url}",
        icon: "whatsapp",
        isExternal: true,
      },
      { label: "Salin Tautan", href: "copy", icon: "copy" },
    ],
  },
];

interface SeedArticle {
  slug: string;
  title: string;
  kicker?: string;
  summary: string;
  body: string[];
  quote?: { text: string; attribution: string };
  list?: { heading: string; items: string[] };
  // Body embeds exercise the Markdown directive paths in the renderer.
  embed?:
    | { type: "youtube"; id: string; title: string }
    | { type: "video"; handle: string };
  categorySlug: string;
  authorEmail: string;
  topicSlugs: string[];
  isBreaking?: boolean;
  isFeatured?: boolean;
  isLive?: boolean;
  views: number;
  readMinutes: number;
  hoursAgo: number;
  coverIndex: number;
  galleryIndexes: number[];
}

const articles: SeedArticle[] = [
  {
    slug: "tahap-dua-pembangunan-kawasan-inti-dimulai-pekan-depan",
    title: "Tahap dua pembangunan kawasan inti dimulai pekan depan",
    kicker: "Infrastruktur",
    summary:
      "Pekerjaan jalan penghubung dan jaringan air bersih menjadi prioritas pertama, sementara hunian pekerja ditargetkan selesai akhir tahun.",
    body: [
      "Pembangunan tahap dua kawasan inti akan dimulai pekan depan setelah proses lelang enam paket pekerjaan dinyatakan selesai. Paket terbesar mencakup jalan penghubung sepanjang 24 kilometer yang menyambungkan kawasan permukiman dengan pusat layanan publik.",
      "Menurut dokumen perencanaan yang dibuka untuk publik, pekerjaan dibagi menjadi tiga klaster agar aktivitas warga di sekitar lokasi tidak terganggu. Klaster pertama berfokus pada drainase dan jaringan air bersih, dua hal yang paling sering dikeluhkan penghuni awal.",
      "Koordinator lapangan proyek, Haryo Saputra, mengatakan jadwal kerja disusun mengikuti pola curah hujan setempat. \"Pekerjaan tanah kami dorong selesai sebelum puncak musim hujan, sisanya pekerjaan struktur yang relatif aman,\" ujarnya saat ditemui di lokasi.",
      "Pengamat tata kota dari sebuah universitas negeri, Prita Larasati, menilai keberhasilan tahap ini akan diukur dari seberapa cepat layanan dasar bisa dipakai warga, bukan dari panjangnya jalan yang dibangun. Ia meminta laporan kemajuan dipublikasikan setiap bulan.",
      "Anggaran tahap dua disebut lebih kecil dari tahap pertama karena sebagian pekerjaan sudah tercakup dalam kontrak sebelumnya. Audit atas tahap pertama dijadwalkan terbit dalam dua bulan mendatang.",
    ],
    quote: {
      text: "Yang warga tunggu bukan gedung baru, tetapi air yang mengalir dan jalan yang bisa dilewati setiap hari.",
      attribution: "Prita Larasati, pengamat tata kota",
    },
    categorySlug: "berita",
    authorEmail: "rani@aktualin.com",
    topicSlugs: ["masa-depan"],
    isBreaking: true,
    isFeatured: true,
    views: 48210,
    readMinutes: 6,
    hoursAgo: 2,
    coverIndex: 22,
    galleryIndexes: [6, 30],
  },
  {
    slug: "banjir-rob-pesisir-utara-dorong-perbaikan-tanggul",
    title: "Banjir rob di pesisir utara dorong percepatan perbaikan tanggul",
    kicker: "Bencana",
    summary:
      "Tujuh kelurahan terdampak sejak Jumat. Pemerintah daerah menyiapkan pompa tambahan dan meninjau ulang rencana tanggul laut.",
    body: [
      "Banjir rob yang terjadi sejak Jumat menggenangi tujuh kelurahan di pesisir utara dengan ketinggian air 20 hingga 60 sentimeter. Sebanyak 1.400 keluarga terdampak, sebagian memilih bertahan di rumah dengan meninggikan perabot.",
      "Badan penanggulangan bencana daerah mengerahkan delapan pompa mobile untuk mempercepat surutnya air. Dua posko kesehatan dibuka untuk menangani keluhan penyakit kulit dan infeksi saluran pernapasan.",
      "Kepala posko penanganan, Wawan Ridwan, menyebut pola rob tahun ini datang lebih awal dibanding dua tahun sebelumnya. \"Kami menyesuaikan jadwal piket karena puncak air kini terjadi pada dini hari,\" katanya.",
      "Peneliti kelautan Sari Handayani mengingatkan penurunan muka tanah membuat tanggul yang dibangun lima tahun lalu tidak lagi memadai. Ia menyarankan kombinasi tanggul, pengendalian air tanah, dan rehabilitasi mangrove.",
    ],
    list: {
      heading: "Langkah yang disiapkan pemerintah daerah",
      items: [
        "Penambahan delapan pompa mobile di tiga titik rawan",
        "Perbaikan 1,8 kilometer tanggul yang retak",
        "Pembatasan pengambilan air tanah untuk industri",
        "Penanaman kembali mangrove di area muara",
      ],
    },
    categorySlug: "berita",
    authorEmail: "rani@aktualin.com",
    topicSlugs: ["bumi-dan-iklim"],
    isFeatured: true,
    views: 35980,
    readMinutes: 5,
    hoursAgo: 4,
    coverIndex: 29,
    galleryIndexes: [36, 31],
  },
  {
    slug: "uji-coba-rute-baru-angkutan-massal-dimulai",
    title: "Uji coba rute baru angkutan massal dimulai tanpa tarif",
    kicker: "Transportasi",
    summary:
      "Tiga koridor baru dioperasikan gratis selama dua pekan untuk mengukur minat penumpang dan waktu tempuh pada jam sibuk.",
    body: [
      "Operator angkutan massal memulai uji coba tiga koridor baru yang menghubungkan kawasan permukiman di pinggiran dengan pusat bisnis. Selama dua pekan pertama, penumpang tidak dikenai tarif.",
      "Uji coba ini bertujuan mengukur waktu tempuh pada jam sibuk serta titik-titik yang membutuhkan prioritas lampu lalu lintas. Data perjalanan akan dipakai menentukan jumlah armada per koridor.",
      "Manajer operasi Ardi Firmansyah menjelaskan setiap bus dilengkapi pencatat jumlah penumpang otomatis. \"Kalau satu koridor konsisten penuh di jam pagi, armadanya kami tambah sebelum tarif resmi berlaku,\" ujarnya.",
      "Komunitas pengguna transportasi publik menyambut rute baru, namun meminta trotoar dan penyeberangan di sekitar perhentian ikut diperbaiki agar penumpang tidak berjalan di badan jalan.",
    ],
    categorySlug: "berita",
    authorEmail: "rani@aktualin.com",
    topicSlugs: ["masa-depan"],
    views: 21450,
    readMinutes: 4,
    hoursAgo: 7,
    coverIndex: 6,
    galleryIndexes: [37],
  },
  {
    slug: "sekolah-di-daerah-terpencil-dapat-jaringan-internet-satelit",
    title: "Sekolah di daerah terpencil mulai terhubung internet satelit",
    kicker: "Pendidikan",
    summary:
      "Sebanyak 320 sekolah di wilayah tanpa jaringan kabel kini punya akses internet. Guru menyoroti kebutuhan pelatihan, bukan hanya perangkat.",
    body: [
      "Program pemasangan internet satelit menjangkau 320 sekolah di wilayah yang belum tersentuh jaringan kabel. Setiap sekolah menerima satu terminal penerima dan perangkat jaringan dasar.",
      "Di salah satu sekolah penerima, jadwal pelajaran komputer kini bisa memakai materi video yang sebelumnya harus diunduh di kota kecamatan. Kepala sekolah menyebut waktu persiapan guru berkurang hampir setengah.",
      "Guru matematika Tari Oktaviani mengatakan perangkat saja tidak cukup. \"Kami butuh pelatihan rutin supaya internet dipakai untuk belajar, bukan sekadar hiburan di jam istirahat,\" katanya.",
      "Evaluasi tahap pertama akan dilakukan pada akhir semester dengan menilai ketersediaan daya listrik, kecepatan rata-rata, dan pemanfaatan dalam rencana pembelajaran.",
    ],
    categorySlug: "berita",
    authorEmail: "fajar@aktualin.com",
    topicSlugs: ["masa-depan"],
    views: 15870,
    readMinutes: 4,
    hoursAgo: 11,
    coverIndex: 10,
    galleryIndexes: [16],
  },
  {
    slug: "harga-pangan-mulai-turun-setelah-pasokan-pulih",
    title: "Harga pangan mulai turun setelah pasokan dari daerah pulih",
    kicker: "Ekonomi Rumah Tangga",
    summary:
      "Cabai dan bawang merah turun hingga 18 persen dalam sepekan, namun pedagang memperingatkan harga masih rentan cuaca.",
    body: [
      "Harga beberapa komoditas pangan di pasar induk turun dalam sepekan terakhir seiring pulihnya pasokan dari daerah produsen. Cabai merah tercatat turun 18 persen dan bawang merah 12 persen.",
      "Pedagang menyebut jalur distribusi yang sebelumnya terganggu akibat cuaca kini kembali normal. Volume kiriman harian naik dari 60 ton menjadi sekitar 95 ton.",
      "Namun pedagang sayur Ningsih Wulandari mengingatkan penurunan ini belum stabil. \"Kalau hujan deras dua atau tiga hari di daerah, harga bisa naik lagi dalam sepekan,\" ujarnya.",
      "Dinas perdagangan menyatakan akan melanjutkan operasi pasar di 14 titik untuk menjaga harga di tingkat konsumen, terutama menjelang periode permintaan tinggi.",
    ],
    categorySlug: "berita",
    authorEmail: "dewi@aktualin.com",
    topicSlugs: [],
    views: 19230,
    readMinutes: 3,
    hoursAgo: 14,
    coverIndex: 35,
    galleryIndexes: [34],
  },
  {
    slug: "layanan-kesehatan-primer-tambah-jam-praktik-sore",
    title: "Puskesmas tambah jam praktik sore untuk pekerja",
    kicker: "Kesehatan",
    summary:
      "Pelayanan hingga pukul 20.00 diuji di 40 fasilitas kesehatan primer agar pekerja tidak perlu mengambil izin kerja.",
    body: [
      "Sebanyak 40 fasilitas kesehatan primer memperpanjang jam layanan hingga pukul 20.00 pada hari kerja. Kebijakan ini menyasar pekerja yang sulit berobat pada jam kantor.",
      "Pada pekan pertama, kunjungan sore menyumbang 22 persen dari total pasien harian di lokasi uji coba. Keluhan terbanyak adalah hipertensi, diabetes, dan infeksi saluran pernapasan.",
      "Dokter layanan primer Ratna Kusuma menyebut perpanjangan jam membantu pasien penyakit kronis lebih disiplin kontrol. \"Kepatuhan minum obat naik kalau jadwal kontrol tidak bentrok dengan jam kerja,\" katanya.",
      "Tantangan utama saat ini adalah penambahan tenaga kesehatan dan insentif jaga sore. Evaluasi menyeluruh dijadwalkan setelah tiga bulan berjalan.",
    ],
    categorySlug: "berita",
    authorEmail: "rani@aktualin.com",
    topicSlugs: ["kesehatan"],
    views: 12980,
    readMinutes: 4,
    hoursAgo: 19,
    coverIndex: 2,
    galleryIndexes: [27],
  },

  {
    slug: "perundingan-dagang-kawasan-masuk-putaran-akhir",
    title: "Perundingan dagang kawasan masuk putaran akhir",
    kicker: "Diplomasi",
    summary:
      "Isu tarif produk pertanian dan standar ketenagakerjaan masih menjadi simpul utama sebelum kesepakatan ditandatangani.",
    body: [
      "Perundingan dagang antarnegara kawasan memasuki putaran akhir dengan dua isu yang belum disepakati, yaitu tarif produk pertanian dan standar ketenagakerjaan. Delegasi menargetkan kesepakatan sebelum akhir kuartal.",
      "Negosiator menyatakan hampir seluruh bab teknis sudah selesai, termasuk prosedur kepabeanan dan pengakuan sertifikasi produk. Bab yang tersisa dinilai paling sensitif secara politik di dalam negeri masing-masing.",
      "Analis perdagangan Gilang Mahendra menilai kesepakatan ini berpotensi menurunkan biaya logistik antarnegara. \"Yang menentukan tetap implementasi di pelabuhan, bukan teks perjanjiannya,\" ujarnya.",
      "Kelompok petani di beberapa negara anggota meminta masa transisi lebih panjang agar produk lokal punya waktu menyesuaikan diri terhadap kompetisi harga.",
    ],
    categorySlug: "dunia",
    authorEmail: "dewi@aktualin.com",
    topicSlugs: [],
    isFeatured: true,
    views: 17340,
    readMinutes: 5,
    hoursAgo: 5,
    coverIndex: 7,
    galleryIndexes: [25, 8],
  },
  {
    slug: "kota-kota-besar-uji-pembatasan-kendaraan-pribadi",
    title: "Kota-kota besar dunia uji pembatasan kendaraan pribadi di pusat kota",
    kicker: "Perkotaan",
    summary:
      "Dari zona rendah emisi hingga jalan tanpa mobil pada akhir pekan, kebijakan ini mengubah wajah jalan kota.",
    body: [
      "Sejumlah kota besar menguji pembatasan kendaraan pribadi di kawasan pusat, mulai dari zona rendah emisi hingga penutupan jalan tertentu pada akhir pekan. Tujuannya menurunkan polusi dan memberi ruang bagi pejalan kaki.",
      "Data awal dari beberapa kota menunjukkan penurunan konsentrasi partikel halus antara 8 hingga 15 persen di area pembatasan. Waktu tempuh angkutan umum juga ikut membaik.",
      "Peneliti transportasi Lukman Hadi mencatat kebijakan ini hanya diterima publik bila alternatif tersedia lebih dulu. \"Pembatasan tanpa angkutan umum yang layak akan berubah menjadi masalah politik,\" katanya.",
      "Pelaku usaha di pusat kota awalnya khawatir kehilangan pelanggan, namun survei di dua kota menunjukkan kunjungan pejalan kaki meningkat setelah enam bulan.",
    ],
    categorySlug: "dunia",
    authorEmail: "fajar@aktualin.com",
    topicSlugs: ["bumi-dan-iklim", "masa-depan"],
    views: 14110,
    readMinutes: 6,
    hoursAgo: 9,
    coverIndex: 37,
    galleryIndexes: [6, 15],
  },
  {
    slug: "riset-global-soroti-ancaman-kekeringan-berkepanjangan",
    title: "Riset global soroti ancaman kekeringan berkepanjangan",
    kicker: "Iklim",
    summary:
      "Laporan terbaru memperkirakan wilayah tropis menghadapi musim kemarau lebih panjang dengan curah hujan yang semakin tidak merata.",
    body: [
      "Laporan riset gabungan beberapa lembaga menyebut wilayah tropis berpotensi mengalami musim kemarau lebih panjang dalam tiga dekade mendatang. Curah hujan diperkirakan makin tidak merata antarbulan.",
      "Dampak terbesar diperkirakan pada pertanian lahan kering dan ketersediaan air baku kota menengah. Laporan merekomendasikan penampungan air hujan skala kawasan sebagai langkah paling cepat diterapkan.",
      "Ahli hidrologi Bimo Setiawan menyebut perencanaan air kota perlu memakai asumsi baru. \"Rancangan lama memakai pola hujan tiga puluh tahun lalu, dan itu sudah tidak relevan,\" ujarnya.",
      "Laporan juga menekankan pentingnya data lokal, karena variasi antarwilayah dalam satu negara bisa lebih besar daripada rata-rata nasionalnya.",
    ],
    categorySlug: "dunia",
    authorEmail: "fajar@aktualin.com",
    topicSlugs: ["bumi-dan-iklim"],
    views: 11240,
    readMinutes: 7,
    hoursAgo: 16,
    coverIndex: 31,
    galleryIndexes: [33, 1],
    embed: {
      type: "youtube",
      id: "aqz-KE-bpKQ",
      title: "Penjelasan singkat: bagaimana kekeringan panjang terbentuk",
    },
  },
  {
    slug: "negara-kepulauan-bangun-jaringan-energi-terbarukan-bersama",
    title: "Negara kepulauan bangun jaringan energi terbarukan bersama",
    kicker: "Energi",
    summary:
      "Proyek kabel bawah laut antarpulau diharapkan menurunkan ketergantungan pada pembangkit diesel di wilayah terluar.",
    body: [
      "Beberapa negara kepulauan sepakat mengembangkan jaringan listrik bersama berbasis energi terbarukan. Proyek ini mencakup kabel bawah laut antarpulau dan pembangkit surya skala menengah.",
      "Target awalnya mengurangi penggunaan pembangkit diesel di pulau-pulau terluar yang biaya bahan bakarnya paling mahal. Tahap pertama mencakup empat pulau dengan total kapasitas 180 megawatt.",
      "Insinyur kelistrikan Arief Budiman menjelaskan tantangan terbesar bukan pembangkitnya, melainkan penyimpanan. \"Tanpa baterai yang memadai, listrik surya tidak bisa diandalkan selepas senja,\" katanya.",
      "Pendanaan proyek berasal dari kombinasi anggaran nasional dan pinjaman lembaga pembangunan, dengan tahap konstruksi pertama dijadwalkan tahun depan.",
    ],
    categorySlug: "dunia",
    authorEmail: "dewi@aktualin.com",
    topicSlugs: ["bumi-dan-iklim", "masa-depan"],
    views: 9870,
    readMinutes: 5,
    hoursAgo: 23,
    coverIndex: 15,
    galleryIndexes: [29],
  },

  {
    slug: "laga-penentuan-liga-berakhir-dramatis-di-menit-akhir",
    title: "Laga penentuan liga berakhir dramatis di menit akhir",
    kicker: "Liga Domestik",
    summary:
      "Gol pada menit 90+4 memastikan tim tuan rumah naik ke posisi kedua dan menjaga peluang gelar hingga pekan terakhir.",
    body: [
      "Pertandingan penentuan di pekan ke-28 berakhir 2-1 untuk tuan rumah setelah gol pada menit 90+4. Hasil ini membawa mereka ke posisi kedua klasemen dengan selisih dua poin dari puncak.",
      "Tim tamu sempat memimpin lewat serangan balik cepat pada babak pertama. Perubahan formasi menjadi tiga bek pada menit ke-60 mengubah arah permainan.",
      "Pelatih tuan rumah Deni Saputra menyebut kemenangan ini hasil kedalaman skuad. \"Dua gol kami lahir dari pemain pengganti, itu yang kami latih sejak pramusim,\" ujarnya dalam konferensi pers.",
      "Dengan dua laga tersisa, perebutan gelar kemungkinan ditentukan pada pekan terakhir karena tiga tim masih berjarak maksimal empat poin.",
    ],
    quote: {
      text: "Dua gol kami lahir dari pemain pengganti, itu yang kami latih sejak pramusim.",
      attribution: "Deni Saputra, pelatih tuan rumah",
    },
    categorySlug: "olahraga",
    authorEmail: "bagus@aktualin.com",
    topicSlugs: [],
    isFeatured: true,
    isLive: true,
    views: 52310,
    readMinutes: 4,
    hoursAgo: 1,
    coverIndex: 12,
    galleryIndexes: [13, 14],
  },
  {
    slug: "ganda-campuran-melangkah-ke-semifinal-turnamen-asia",
    title: "Ganda campuran melangkah ke semifinal turnamen Asia",
    kicker: "Bulu Tangkis",
    summary:
      "Kemenangan rubber game atas unggulan kedua membuka peluang gelar pertama pasangan ini pada musim ini.",
    body: [
      "Pasangan ganda campuran Indonesia melangkah ke semifinal setelah menang rubber game 21-19, 18-21, 21-16 atas unggulan kedua. Pertandingan berlangsung 71 menit.",
      "Kunci kemenangan ada pada permainan depan net di gim ketiga, saat mereka menguasai reli pendek dan memaksa lawan melakukan kesalahan servis.",
      "Pelatih ganda campuran Hendra Mulya menilai penempatan bola sudah membaik dibanding turnamen sebelumnya. \"Yang masih perlu dibenahi adalah konsistensi di awal gim kedua,\" katanya.",
      "Di semifinal, mereka akan menghadapi pasangan tuan rumah yang belum pernah dikalahkan dalam tiga pertemuan terakhir.",
    ],
    categorySlug: "olahraga",
    authorEmail: "bagus@aktualin.com",
    topicSlugs: [],
    views: 28740,
    readMinutes: 3,
    hoursAgo: 6,
    coverIndex: 13,
    galleryIndexes: [14],
  },
  {
    slug: "program-pembinaan-usia-muda-mulai-tunjukkan-hasil",
    title: "Program pembinaan usia muda mulai tunjukkan hasil",
    kicker: "Pembinaan",
    summary:
      "Delapan pemain jebolan akademi kini jadi langganan tim utama. Pelatih menyebut kuncinya jam bermain, bukan pemusatan latihan panjang.",
    body: [
      "Program pembinaan usia muda yang dimulai lima tahun lalu kini menghasilkan delapan pemain yang masuk rotasi tim utama di berbagai klub. Enam di antaranya telah tampil di tim nasional kelompok umur.",
      "Pengelola akademi menyebut perubahan terbesar adalah kompetisi reguler sepanjang tahun, bukan pemusatan latihan jangka panjang tanpa pertandingan.",
      "Direktur teknik akademi Sigit Pranoto mengatakan pemain muda butuh menit bermain di tekanan nyata. \"Satu pertandingan kompetitif setara beberapa sesi latihan taktik,\" ujarnya.",
      "Tantangan selanjutnya adalah pemerataan fasilitas, karena mayoritas akademi berkualitas masih terkonsentrasi di beberapa kota besar.",
    ],
    categorySlug: "olahraga",
    authorEmail: "bagus@aktualin.com",
    topicSlugs: [],
    views: 13620,
    readMinutes: 5,
    hoursAgo: 13,
    coverIndex: 14,
    galleryIndexes: [12],
  },
  {
    slug: "maraton-kota-diikuti-15-ribu-pelari",
    title: "Maraton kota diikuti 15 ribu pelari dari 32 negara",
    kicker: "Atletik",
    summary:
      "Rute baru melewati kawasan kota lama. Penyelenggara menerapkan pembatasan jumlah peserta untuk alasan keselamatan.",
    body: [
      "Maraton tahunan kota diikuti 15 ribu pelari dari 32 negara dengan rute baru yang melewati kawasan kota lama. Penyelenggara membatasi kuota peserta demi keselamatan di tikungan sempit.",
      "Kategori maraton penuh dimenangkan pelari asal Afrika Timur dengan catatan 2 jam 11 menit, sementara kategori nasional dikuasai pelari dari klub lokal.",
      "Dokter penyelenggara Yoga Prasetya menyebut jumlah kasus kelelahan panas menurun dibanding tahun lalu. \"Start lebih pagi dan titik air lebih rapat sangat membantu,\" katanya.",
      "Panitia mencatat kegiatan ini mendatangkan okupansi hotel di atas 80 persen selama akhir pekan penyelenggaraan.",
    ],
    categorySlug: "olahraga",
    authorEmail: "bagus@aktualin.com",
    topicSlugs: ["kesehatan"],
    views: 10420,
    readMinutes: 3,
    hoursAgo: 21,
    coverIndex: 13,
    galleryIndexes: [37],
  },

  {
    slug: "indeks-saham-ditutup-menguat-didorong-sektor-energi",
    title: "Indeks saham ditutup menguat didorong sektor energi",
    kicker: "Pasar Modal",
    summary:
      "Indeks naik 1,2 persen dengan nilai transaksi Rp12,4 triliun. Investor asing mencatat beli bersih setelah tiga hari keluar.",
    body: [
      "Indeks harga saham gabungan ditutup menguat 1,2 persen dengan nilai transaksi Rp12,4 triliun. Penguatan terutama disumbang saham sektor energi dan perbankan besar.",
      "Investor asing mencatat beli bersih setelah tiga hari berturut-turut keluar dari pasar. Pelaku pasar mengaitkannya dengan ekspektasi suku bunga yang lebih stabil.",
      "Analis pasar modal Rendra Wicaksana mengingatkan penguatan ini belum didukung volume yang merata. \"Kenaikan masih bertumpu pada sedikit saham berkapitalisasi besar,\" ujarnya.",
      "Untuk pekan depan, perhatian pelaku pasar tertuju pada rilis data inflasi dan laporan keuangan kuartalan emiten komoditas.",
    ],
    categorySlug: "bisnis",
    authorEmail: "dewi@aktualin.com",
    topicSlugs: [],
    isFeatured: true,
    views: 24180,
    readMinutes: 4,
    hoursAgo: 3,
    coverIndex: 24,
    galleryIndexes: [25, 8],
  },
  {
    slug: "usaha-kecil-manfaatkan-pembayaran-digital-untuk-ekspansi",
    title: "Usaha kecil manfaatkan pembayaran digital untuk ekspansi",
    kicker: "UMKM",
    summary:
      "Riwayat transaksi digital kini jadi dasar penilaian kredit, membuka pembiayaan bagi pelaku usaha tanpa agunan.",
    body: [
      "Pelaku usaha kecil semakin memanfaatkan riwayat transaksi digital sebagai dasar pengajuan pembiayaan. Beberapa lembaga keuangan mulai menilai kelayakan kredit dari arus kas, bukan hanya agunan.",
      "Survei terhadap 1.200 pelaku usaha menunjukkan 63 persen responden mencatat kenaikan penjualan setelah menerima pembayaran nontunai, terutama dari pelanggan baru.",
      "Pemilik warung kopi Ayu Kartika mengatakan pencatatan otomatis membantunya mengelola stok. \"Saya baru sadar menu mana yang sebenarnya tidak laku,\" ujarnya.",
      "Pengamat keuangan mengingatkan risiko utang berlebih tetap ada, sehingga literasi keuangan perlu berjalan bersamaan dengan kemudahan akses pembiayaan.",
    ],
    categorySlug: "bisnis",
    authorEmail: "dewi@aktualin.com",
    topicSlugs: ["masa-depan"],
    views: 16730,
    readMinutes: 5,
    hoursAgo: 10,
    coverIndex: 26,
    galleryIndexes: [34, 17],
  },
  {
    slug: "biaya-logistik-turun-setelah-digitalisasi-pelabuhan",
    title: "Biaya logistik turun setelah digitalisasi layanan pelabuhan",
    kicker: "Logistik",
    summary:
      "Waktu bongkar muat berkurang rata-rata sembilan jam. Pengusaha meminta sistem serupa diterapkan di pelabuhan kecil.",
    body: [
      "Digitalisasi layanan di beberapa pelabuhan utama menurunkan waktu bongkar muat rata-rata sembilan jam per kapal. Pengurusan dokumen yang sebelumnya manual sekarang dilakukan satu pintu.",
      "Perusahaan pelayaran mencatat penurunan biaya tambat dan penyimpanan kontainer. Penghematan paling terasa pada komoditas yang mudah rusak.",
      "Ketua asosiasi pengusaha logistik Taufik Hidayat meminta sistem serupa diperluas. \"Rantai pasok tidak akan efisien kalau hanya pelabuhan besar yang rapi,\" katanya.",
      "Pengelola pelabuhan menyatakan tahap berikutnya adalah integrasi jadwal truk agar antrean di gerbang tidak menumpuk pada jam tertentu.",
    ],
    categorySlug: "bisnis",
    authorEmail: "dewi@aktualin.com",
    topicSlugs: [],
    views: 11890,
    readMinutes: 4,
    hoursAgo: 18,
    coverIndex: 7,
    galleryIndexes: [22],
    embed: { type: "video", handle: "video-pelabuhan" },
  },

  {
    slug: "model-kecerdasan-buatan-lokal-dilatih-dengan-bahasa-daerah",
    title: "Model kecerdasan buatan lokal dilatih dengan bahasa daerah",
    kicker: "Kecerdasan Buatan",
    summary:
      "Tim peneliti mengumpulkan 4.000 jam rekaman suara dari sepuluh bahasa daerah untuk membangun pengenal suara yang lebih adil.",
    body: [
      "Tim peneliti dari beberapa universitas mengembangkan model pengenal suara yang dilatih dengan 4.000 jam rekaman dari sepuluh bahasa daerah. Tujuannya mengurangi kesenjangan akurasi antara bahasa nasional dan bahasa lokal.",
      "Rekaman dikumpulkan bersama komunitas penutur dengan skema persetujuan terbuka. Peneliti menyatakan data akan dibuka untuk riset non-komersial.",
      "Peneliti utama proyek Dian Permata menjelaskan tantangan terbesar adalah variasi dialek. \"Satu bahasa bisa punya lima varian pelafalan yang semua harus terwakili,\" ujarnya.",
      "Uji awal menunjukkan tingkat kesalahan kata turun dari 29 persen menjadi 14 persen untuk tiga bahasa dengan data paling lengkap.",
    ],
    categorySlug: "teknologi",
    authorEmail: "fajar@aktualin.com",
    topicSlugs: ["masa-depan"],
    isFeatured: true,
    views: 31240,
    readMinutes: 7,
    hoursAgo: 5,
    coverIndex: 19,
    galleryIndexes: [18, 16],
    embed: {
      type: "youtube",
      id: "aqz-KE-bpKQ",
      title: "Demo model pengenal suara bahasa daerah",
    },
  },
  {
    slug: "aturan-perlindungan-data-pribadi-masuk-tahap-penegakan",
    title: "Aturan perlindungan data pribadi masuk tahap penegakan",
    kicker: "Kebijakan Digital",
    summary:
      "Perusahaan wajib menunjuk pejabat pelindung data dan melaporkan insiden kebocoran dalam 3x24 jam.",
    body: [
      "Tahap penegakan aturan perlindungan data pribadi mulai berlaku bagi perusahaan dengan pemrosesan data skala besar. Kewajiban utamanya menunjuk pejabat pelindung data dan melaporkan insiden dalam 3x24 jam.",
      "Sejumlah perusahaan teknologi menyatakan telah menyesuaikan kebijakan privasi dan memperbarui formulir persetujuan pengguna. Perusahaan menengah mengaku masih menyiapkan perangkat audit internal.",
      "Konsultan keamanan informasi Yoga Pratama mencatat kesiapan masih tidak merata. \"Banyak yang sudah punya dokumen kebijakan, tetapi belum pernah menguji prosedur tanggap insiden,\" katanya.",
      "Pengawas menyatakan tahun pertama akan difokuskan pada pembinaan, dengan sanksi administratif untuk pelanggaran berulang.",
    ],
    list: {
      heading: "Kewajiban utama bagi pengendali data",
      items: [
        "Menunjuk pejabat pelindung data",
        "Menyediakan dasar hukum pemrosesan yang jelas",
        "Melaporkan kebocoran data dalam 3x24 jam",
        "Menyimpan rekam jejak aktivitas pemrosesan",
      ],
    },
    categorySlug: "teknologi",
    authorEmail: "fajar@aktualin.com",
    topicSlugs: ["masa-depan"],
    views: 18450,
    readMinutes: 6,
    hoursAgo: 12,
    coverIndex: 18,
    galleryIndexes: [19],
  },
  {
    slug: "startup-energi-uji-baterai-penyimpanan-skala-rumah",
    title: "Startup energi uji baterai penyimpanan skala rumah tangga",
    kicker: "Energi Bersih",
    summary:
      "Paket panel surya dan baterai 5 kWh diuji di 200 rumah. Hasil awal: tagihan listrik turun 40 persen pada rumah dengan konsumsi siang tinggi.",
    body: [
      "Sebuah perusahaan rintisan energi menguji paket panel surya dan baterai penyimpanan 5 kWh di 200 rumah. Program ini berjalan enam bulan dengan pemantauan konsumsi harian.",
      "Hasil awal menunjukkan penurunan tagihan listrik hingga 40 persen pada rumah dengan konsumsi siang tinggi. Rumah yang aktivitasnya terpusat malam mencatat penghematan lebih kecil.",
      "Kepala teknologi perusahaan Aulia Rahman menyebut harga baterai masih menjadi penentu utama. \"Tanpa penurunan harga, waktu balik modal terlalu panjang bagi rumah tangga,\" ujarnya.",
      "Program berikutnya akan menguji skema berbagi daya antartetangga dalam satu klaster perumahan.",
    ],
    categorySlug: "teknologi",
    authorEmail: "fajar@aktualin.com",
    topicSlugs: ["bumi-dan-iklim", "masa-depan"],
    views: 14890,
    readMinutes: 5,
    hoursAgo: 17,
    coverIndex: 15,
    galleryIndexes: [20, 28],
  },
  {
    slug: "panduan-memilih-ponsel-tanpa-tergoda-spesifikasi",
    title: "Panduan memilih ponsel tanpa tergoda daftar spesifikasi",
    kicker: "Ulasan",
    summary:
      "Dukungan pembaruan keamanan dan ketersediaan suku cadang lebih menentukan umur pakai daripada jumlah megapiksel kamera.",
    body: [
      "Memilih ponsel kini lebih rumit karena perbedaan performa antarkelas harga makin kecil. Faktor yang sering diabaikan pembeli adalah lama dukungan pembaruan keamanan.",
      "Pengujian kami pada enam model kelas menengah menunjukkan perbedaan paling terasa justru pada kualitas layar di bawah sinar matahari dan konsistensi kamera malam.",
      "Teknisi servis Rama Aditya menambahkan ketersediaan suku cadang menentukan umur pakai. \"Ponsel bagus tapi layarnya sulit dicari akan cepat berakhir di lemari,\" katanya.",
      "Untuk pemakaian lima tahun, kami menyarankan memprioritaskan baterai yang bisa diganti resmi, dukungan pembaruan panjang, dan layanan servis di kota terdekat.",
    ],
    categorySlug: "teknologi",
    authorEmail: "fajar@aktualin.com",
    topicSlugs: [],
    views: 22610,
    readMinutes: 6,
    hoursAgo: 25,
    coverIndex: 16,
    galleryIndexes: [19],
  },

  {
    slug: "festival-musik-tiga-panggung-kembali-digelar",
    title: "Festival musik tiga panggung kembali digelar akhir bulan",
    kicker: "Musik",
    summary:
      "Empat puluh penampil mengisi tiga panggung, dengan satu panggung khusus untuk musisi daerah yang belum pernah tampil di festival besar.",
    body: [
      "Festival musik tahunan kembali digelar akhir bulan dengan 40 penampil di tiga panggung. Penyelenggara menyiapkan satu panggung khusus untuk musisi daerah yang belum pernah tampil di festival besar.",
      "Tiket tahap pertama habis dalam enam jam, sementara tahap kedua dibuka pekan ini. Penyelenggara menambah kapasitas area berdiri sebesar 15 persen.",
      "Direktur festival Tama Wirawan mengatakan kurasi tahun ini menekankan keberagaman genre. \"Kami ingin pengunjung menemukan satu nama baru yang tidak mereka cari,\" ujarnya.",
      "Panitia juga menyiapkan layanan antar-jemput dari dua titik transit untuk mengurangi kepadatan kendaraan pribadi di sekitar venue.",
    ],
    categorySlug: "hiburan",
    authorEmail: "sinta@aktualin.com",
    topicSlugs: [],
    isFeatured: true,
    views: 27310,
    readMinutes: 4,
    hoursAgo: 8,
    coverIndex: 20,
    galleryIndexes: [21, 20],
  },
  {
    slug: "film-panjang-sutradara-muda-raih-penghargaan-festival",
    title: "Film panjang sutradara muda raih penghargaan festival",
    kicker: "Film",
    summary:
      "Drama keluarga berlatar kota pelabuhan ini digarap 23 hari dengan pemain non-profesional dari komunitas setempat.",
    body: [
      "Film panjang pertama seorang sutradara muda meraih penghargaan sutradara terbaik di sebuah festival regional. Film drama keluarga ini berlatar kota pelabuhan kecil.",
      "Produksi berlangsung 23 hari dengan sebagian besar pemain berasal dari komunitas setempat yang tidak berlatar akting profesional.",
      "Sutradara Kirana Adhiwijaya menyebut keterbatasan justru membentuk gaya filmnya. \"Kami kehilangan kemewahan pengambilan ulang, jadi adegan dibangun dari percakapan yang jujur,\" katanya.",
      "Film akan diputar terbatas di sepuluh kota sebelum masuk layanan streaming pada kuartal berikutnya.",
    ],
    categorySlug: "hiburan",
    authorEmail: "sinta@aktualin.com",
    topicSlugs: [],
    views: 15420,
    readMinutes: 5,
    hoursAgo: 20,
    coverIndex: 21,
    galleryIndexes: [23],
  },

  {
    slug: "pengrajin-tenun-regenerasi-lewat-kelas-daring",
    title: "Pengrajin tenun lakukan regenerasi lewat kelas daring",
    kicker: "Kriya",
    summary:
      "Perajin senior mengajar lewat video agar motif lama tidak hilang. Peserta termuda berusia 17 tahun.",
    body: [
      "Komunitas perajin tenun membuka kelas daring untuk mengajarkan motif lama yang jumlah penenunnya terus menyusut. Peserta termuda berusia 17 tahun dan berasal dari luar daerah asal motif.",
      "Kelas dibuat setelah pendataan menemukan hanya sembilan perajin yang masih menguasai salah satu motif tertua di wilayah itu, semuanya di atas 60 tahun.",
      "Perajin senior Ibu Marsinah mengaku awalnya ragu mengajar lewat video. \"Tetapi lebih baik diajarkan dari jauh daripada motifnya hilang bersama kami,\" ujarnya.",
      "Rekaman kelas diarsipkan bersama catatan teknik dan pola warna, lalu disimpan di pusat dokumentasi daerah agar dapat diakses generasi berikutnya.",
    ],
    categorySlug: "budaya",
    authorEmail: "sinta@aktualin.com",
    topicSlugs: ["jelajah"],
    isFeatured: true,
    views: 13180,
    readMinutes: 6,
    hoursAgo: 15,
    coverIndex: 10,
    galleryIndexes: [35, 30],
  },
  {
    slug: "kota-lama-dihidupkan-kembali-lewat-ruang-publik",
    title: "Kawasan kota lama dihidupkan kembali lewat ruang publik",
    kicker: "Kota",
    summary:
      "Pedestrianisasi dan pasar akhir pekan mengubah kawasan yang sebelumnya sepi setelah jam kantor.",
    body: [
      "Kawasan kota lama yang sebelumnya sepi setelah jam kantor kini ramai pada akhir pekan setelah penataan trotoar dan pembukaan pasar temporer. Kunjungan tercatat naik tiga kali lipat.",
      "Penataan dilakukan bertahap dengan melibatkan pemilik bangunan dan pedagang lama. Beberapa bangunan tua direstorasi menjadi kafe dan ruang pameran tanpa mengubah fasad.",
      "Arsitek konservasi Reza Alfian mengingatkan risiko kawasan menjadi terlalu seragam. \"Kalau semua jadi kafe, yang hilang adalah kehidupan sehari-harinya,\" katanya.",
      "Pemerintah kota menyatakan tahap berikutnya adalah menambah hunian terjangkau agar kawasan tetap berpenghuni di luar jam kunjungan wisata.",
    ],
    categorySlug: "budaya",
    authorEmail: "sinta@aktualin.com",
    topicSlugs: ["jelajah"],
    views: 10760,
    readMinutes: 5,
    hoursAgo: 27,
    coverIndex: 30,
    galleryIndexes: [37, 9],
  },

  {
    slug: "rute-pendakian-baru-dibuka-dengan-kuota-harian",
    title: "Rute pendakian baru dibuka dengan kuota harian",
    kicker: "Jelajah",
    summary:
      "Jalur sepanjang 11 kilometer ini dibatasi 150 pendaki per hari dan mewajibkan pemandu lokal.",
    body: [
      "Sebuah jalur pendakian baru sepanjang 11 kilometer resmi dibuka dengan pembatasan 150 pendaki per hari. Setiap kelompok wajib didampingi pemandu lokal bersertifikat.",
      "Jalur melewati tiga zona vegetasi berbeda dan dua titik sumber air. Pengelola memasang papan informasi serta jalur evakuasi di dua lokasi rawan.",
      "Ketua kelompok pemandu Satria Wibowo mengatakan kuota menjaga jalur tetap aman. \"Jalur sempit dan tanahnya mudah longsor kalau dilalui terlalu banyak orang,\" ujarnya.",
      "Pendaftaran dilakukan daring maksimal tujuh hari sebelum pendakian, dengan pemeriksaan perlengkapan wajib di pos awal.",
    ],
    categorySlug: "gaya-hidup",
    authorEmail: "sinta@aktualin.com",
    topicSlugs: ["jelajah", "kesehatan"],
    isFeatured: true,
    views: 20140,
    readMinutes: 5,
    hoursAgo: 6,
    coverIndex: 33,
    galleryIndexes: [36, 31],
  },
  {
    slug: "pola-tidur-pekerja-giliran-dan-cara-memperbaikinya",
    title: "Pola tidur pekerja giliran dan cara memperbaikinya",
    kicker: "Kesehatan",
    summary:
      "Penelitian menunjukkan paparan cahaya terjadwal dan tidur siang singkat lebih efektif daripada menambah durasi tidur akhir pekan.",
    body: [
      "Pekerja dengan jadwal giliran menghadapi risiko gangguan tidur yang lebih tinggi. Penelitian terbaru menyoroti pentingnya pengaturan paparan cahaya, bukan hanya durasi tidur.",
      "Paparan cahaya terang pada awal giliran dan penggelapan ruangan saat tidur siang terbukti membantu tubuh menyesuaikan ritme sirkadian lebih cepat.",
      "Spesialis kedokteran tidur Laras Ayuningtyas menyebut kebiasaan membalas kurang tidur di akhir pekan tidak efektif. \"Tubuh tidak bisa menabung tidur seperti menabung uang,\" katanya.",
      "Untuk pekerja malam, ia menyarankan tidur siang 20 hingga 30 menit sebelum giliran dan membatasi kafein empat jam sebelum waktu tidur utama.",
    ],
    list: {
      heading: "Yang bisa dicoba pekerja giliran",
      items: [
        "Tidur siang 20-30 menit sebelum giliran malam",
        "Gunakan penutup mata dan gorden gelap saat tidur siang",
        "Batasi kafein empat jam sebelum tidur utama",
        "Jaga jadwal tidur tetap, termasuk di hari libur",
      ],
    },
    categorySlug: "gaya-hidup",
    authorEmail: "rani@aktualin.com",
    topicSlugs: ["kesehatan"],
    views: 17980,
    readMinutes: 6,
    hoursAgo: 22,
    coverIndex: 2,
    galleryIndexes: [28],
  },
  {
    slug: "kuliner-pasar-pagi-yang-bertahan-tiga-generasi",
    title: "Kuliner pasar pagi yang bertahan tiga generasi",
    kicker: "Kuliner",
    summary:
      "Resep tidak berubah, tetapi cara berjualan berubah total: dari gerobak kayu ke pesanan daring sejak pukul lima pagi.",
    body: [
      "Beberapa pedagang kuliner di pasar pagi ini telah berjualan selama tiga generasi dengan resep yang hampir tidak berubah. Yang berubah adalah cara mereka menjangkau pembeli.",
      "Pesanan daring kini menyumbang sekitar sepertiga penjualan harian, sebagian masuk sejak pukul lima pagi sebelum pasar resmi dibuka.",
      "Penjual generasi ketiga Hesti Nurlaila mengatakan tantangan terbesar justru pasokan bahan. \"Kalau bumbu dasarnya diganti, pelanggan lama langsung tahu,\" ujarnya.",
      "Pengelola pasar sedang menyiapkan area khusus pengambilan pesanan daring agar lorong pasar tidak macet pada jam sibuk pagi.",
    ],
    categorySlug: "gaya-hidup",
    authorEmail: "sinta@aktualin.com",
    topicSlugs: ["jelajah"],
    views: 14320,
    readMinutes: 4,
    hoursAgo: 30,
    coverIndex: 34,
    galleryIndexes: [35, 29],
  },
];

function hoursAgo(hours: number) {
  return new Date(Date.now() - hours * 60 * 60 * 1000);
}

// Turn the structured sample body into the Markdown an editor would write:
// paragraphs, a pull-quote, a list, and gallery images interleaved the same way
// the old block seed did.
function buildContent(article: SeedArticle): string {
  const parts: string[] = [];

  article.body.forEach((paragraph, index) => {
    parts.push(paragraph);

    if (index === 1 && article.galleryIndexes[0] !== undefined) {
      parts.push(`::media{handle="${imageHandle(article.galleryIndexes[0])}"}`);
    }

    if (index === 2 && article.quote) {
      parts.push(`> ${article.quote.text}\n>\n> — ${article.quote.attribution}`);
    }

    if (index === 2 && article.list) {
      const items = article.list.items.map((item) => `- ${item}`).join("\n");
      parts.push(`## ${article.list.heading}\n\n${items}`);
    }
  });

  if (article.galleryIndexes[1] !== undefined) {
    parts.push(`::media{handle="${imageHandle(article.galleryIndexes[1])}"}`);
  }

  if (article.embed) {
    parts.push(
      article.embed.type === "youtube"
        ? `::youtube{id="${article.embed.id}" title="${article.embed.title}"}`
        : `::media{handle="${article.embed.handle}"}`,
    );
  }

  return parts.join("\n\n");
}

async function main() {
  console.log("Membersihkan data lama...");
  await deleteAllAuthUsers();
  await prisma.articleMedia.deleteMany();
  await prisma.article.deleteMany();
  await prisma.topic.deleteMany();
  await prisma.category.deleteMany();
  await prisma.user.deleteMany();
  await prisma.mediaAsset.deleteMany();
  await prisma.linkItem.deleteMany();
  await prisma.linkGroup.deleteMany();
  await prisma.contentString.deleteMany();

  console.log("Menulis string konten dan tautan...");
  await prisma.contentString.createMany({
    data: Object.entries(STRING_DEFAULTS).map(([key, value]) => ({
      key,
      value,
      group: stringGroup(key as keyof typeof STRING_DEFAULTS),
    })),
  });

  for (const group of LINK_GROUPS) {
    const { items, ...data } = group;
    await prisma.linkGroup.create({
      data: {
        ...data,
        items: {
          create: items.map((item, index) => ({ ...item, order: index + 1 })),
        },
      },
    });
  }

  console.log(`Menulis ${MANIFEST.length} aset media...`);
  const mediaRecords = new Map<string, string>();
  for (const entry of MANIFEST) {
    const created = await prisma.mediaAsset.create({
      data: {
        handle: entry.handle,
        kind: entry.kind,
        url: entry.url,
        storageKey: entry.storageKey,
        mimeType: entry.mimeType,
        byteSize: entry.byteSize,
        alt: entry.alt,
        caption: entry.caption ?? null,
        credit: entry.credit ?? null,
        width: entry.width,
        height: entry.height,
        posterUrl: entry.posterUrl ?? null,
        durationMs: entry.durationMs ?? null,
      },
    });
    mediaRecords.set(created.handle, created.id);
  }

  function mediaId(handle: string) {
    const id = mediaRecords.get(handle);
    if (!id) throw new Error(`Media handle not in manifest: ${handle}`);
    return id;
  }

  console.log("Menulis pengguna, kategori, dan topik...");
  const supabase = supabaseAdmin();
  const userRecords = new Map<string, string>();
  for (const user of users) {
    const { avatarUrl: _avatarUrl, ...data } = user;
    const avatar = AVATARS.find((entry) => entry.email === user.email);

    // Identity lives in Supabase Auth; the row below is metadata keyed by it.
    const { data: authData, error } = await supabase.auth.admin.createUser({
      email: user.email,
      password: SEED_PASSWORD,
      email_confirm: true,
      user_metadata: { name: user.name },
    });
    if (error) throw new Error(`createUser ${user.email}: ${error.message}`);

    const created = await prisma.user.create({
      data: {
        ...data,
        id: authData.user.id,
        avatarId: avatar ? mediaId(avatar.handle) : null,
      },
    });
    userRecords.set(created.email, created.id);
  }

  const categoryRecords = new Map<string, string>();
  for (const category of categories) {
    const created = await prisma.category.create({ data: category });
    categoryRecords.set(created.slug, created.id);
  }
  for (const child of childCategories) {
    const { parentSlug, ...data } = child;
    const created = await prisma.category.create({
      data: { ...data, parentId: categoryRecords.get(parentSlug)! },
    });
    categoryRecords.set(created.slug, created.id);
  }

  const topicRecords = new Map<string, string>();
  for (const topic of topics) {
    // The hero image is not stored on the seed object; TOPIC_HEROES maps the
    // topic slug to the photo asset that was uploaded to R2.
    const hero = TOPIC_HEROES.find((entry) => entry.slug === topic.slug);
    const created = await prisma.topic.create({
      data: {
        ...topic,
        heroImageId: hero ? mediaId(imageHandle(hero.imageIndex)) : null,
      },
    });
    topicRecords.set(created.slug, created.id);
  }

  console.log(`Menulis ${articles.length} artikel beserta media dan Markdown-nya...`);
  const reviewerIds = [userRecords.get("fajar@aktualin.com")!, userRecords.get("sinta@aktualin.com")!];

  for (const [index, article] of articles.entries()) {
    const content = buildContent(article);

    await prisma.article.create({
      data: {
        slug: article.slug,
        title: article.title,
        kicker: article.kicker,
        summary: article.summary,
        content,
        contentText: markdownToPlainText(content),
        status: "PUBLISHED",
        isBreaking: article.isBreaking ?? false,
        isFeatured: article.isFeatured ?? false,
        isLive: article.isLive ?? false,
        readMinutes: article.readMinutes,
        views: article.views,
        publishedAt: hoursAgo(article.hoursAgo),
        categoryId: categoryRecords.get(article.categorySlug)!,
        authorId: userRecords.get(article.authorEmail)!,
        reviewerId: reviewerIds[index % reviewerIds.length],
        coverId: mediaId(imageHandle(article.coverIndex)),
        topics: {
          connect: article.topicSlugs.map((slug) => ({ id: topicRecords.get(slug)! })),
        },
        media: {
          create: article.galleryIndexes.map((galleryIndex, position) => ({
            role: "GALLERY" as const,
            sortOrder: position + 1,
            caption: `${imageAlt(galleryIndex)} — dokumentasi pendukung laporan ini.`,
            credit: CREDITS[(index + position + 1) % CREDITS.length],
            mediaId: mediaId(imageHandle(galleryIndex)),
          })),
        },
      },
    });
  }

  const counts = {
    pengguna: await prisma.user.count(),
    kategori: await prisma.category.count(),
    topik: await prisma.topic.count(),
    artikel: await prisma.article.count(),
    media: await prisma.mediaAsset.count(),
    galeri: await prisma.articleMedia.count(),
    string: await prisma.contentString.count(),
    tautan: await prisma.linkItem.count(),
  };
  console.log("Seed selesai:", counts);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
