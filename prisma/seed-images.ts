// Sample media used by the demo seed. Kept in its own module because the R2
// migration script (scripts/migrate-seed-images-to-r2.ts) uploads exactly this
// set and writes prisma/media-manifest.json, which the seed then reads back.
//
// Every photo is a placeholder from Unsplash; nothing here claims to depict a
// real event covered by Aktualin.

export interface SeedImage {
  id: string;
  alt: string;
}

export const IMAGES: SeedImage[] = [
  { id: "1451187580459-43490279c0fa", alt: "Jaringan cahaya kota dilihat dari luar angkasa" },
  { id: "1470770841072-f978cf4d019e", alt: "Danau tenang dikelilingi hutan pinus" },
  { id: "1505751172876-fa1923c5c528", alt: "Peralatan laboratorium medis" },
  { id: "1518548419970-58e3b4079ab2", alt: "Perahu kayu di laut biru" },
  { id: "1495020689067-958852a7765e", alt: "Meja kerja redaksi dengan koran" },
  { id: "1504711434969-e33886168f5c", alt: "Tumpukan surat kabar harian" },
  { id: "1611974789855-9c2a0a7236a3", alt: "Lalu lintas jalan raya pada jam sibuk" },
  { id: "1526304640581-d334cdbbf45e", alt: "Bongkar muat kontainer di pelabuhan" },
  { id: "1559526324-4b87b5e36e44", alt: "Deretan gedung perkantoran" },
  { id: "1486406146926-c627a92ad1ab", alt: "Gedung bertingkat dilihat dari bawah" },
  { id: "1543269865-cbf427effbad", alt: "Mahasiswa berdiskusi di kampus" },
  { id: "1521737711867-e3b97375f902", alt: "Rapat tim di ruang kerja" },
  { id: "1517935706615-2717063c2225", alt: "Stadion sepak bola pada malam hari" },
  { id: "1541888946425-d81bb19240f5", alt: "Pelari menapaki lintasan atletik" },
  { id: "1552674605-db6ffd4facb5", alt: "Bola basket di lapangan terbuka" },
  { id: "1574629810360-7efbbe195018", alt: "Panel surya di bawah langit cerah" },
  { id: "1496181133206-80ce9b88a853", alt: "Komputer jinjing di atas meja kayu" },
  { id: "1522071820081-009f0129c71c", alt: "Tim bekerja di ruang rapat" },
  { id: "1555949963-aa79dcee981c", alt: "Baris kode pada layar komputer" },
  { id: "1593941707882-a5bba14938c7", alt: "Papan sirkuit elektronik" },
  { id: "1517466787929-bc90951d0974", alt: "Panggung konser dengan tata lampu" },
  { id: "1540575467063-178a50c2df87", alt: "Penonton menikmati pertunjukan musik" },
  { id: "1431324155629-1a6deb1dec8d", alt: "Pekerja konstruksi di proyek bangunan" },
  { id: "1507003211169-0a1dd7228f2d", alt: "Potret pria mengenakan kemeja" },
  { id: "1573164713988-8665fc963095", alt: "Layar grafik pasar saham" },
  { id: "1551288049-bebda4e38f71", alt: "Grafik analitik di layar monitor" },
  { id: "1460925895917-afdab827c52f", alt: "Meja kerja dengan papan data" },
  { id: "1556761175-5973dc0f32e7", alt: "Diskusi kantor di depan papan tulis" },
  { id: "1591696205602-2f950c417cb9", alt: "Ruang kerja minimalis" },
  { id: "1535223289827-42f1e9919769", alt: "Perahu nelayan menjelang senja" },
  { id: "1527576539890-dfa815648363", alt: "Fasad gedung modern" },
  { id: "1472214103451-9374bd1c798e", alt: "Hutan hijau dari ketinggian" },
  { id: "1476514525535-07fb3b4ae5f1", alt: "Jalan pedesaan di antara pepohonan" },
  { id: "1506905925346-21bda4d32df4", alt: "Pegunungan berkabut saat pagi" },
  { id: "1533777857889-4be7c70b33f7", alt: "Hidangan di meja makan" },
  { id: "1604537529428-15bcbeecfe4d", alt: "Pasar tradisional dengan aneka sayur" },
  { id: "1501785888041-af3ef285b470", alt: "Danau di antara perbukitan" },
  { id: "1515896769750-31548aa180ed", alt: "Jalan kota dengan pejalan kaki" },
];

export const CREDITS = [
  "Aktualin/Dok. Redaksi",
  "Aktualin/Rangga Satria",
  "Aktualin/Mira Hastuti",
  "Dok. Pemerintah Daerah",
  "Aktualin/Yusuf Ramadhan",
];

export function imageUrl(index: number, width: number) {
  const photo = IMAGES[index % IMAGES.length];
  return `https://images.unsplash.com/photo-${photo.id}?w=${width}&q=70&auto=format&fit=crop`;
}

export function imageAlt(index: number) {
  return IMAGES[index % IMAGES.length].alt;
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// A stable, human-typable handle per photo, used inside Markdown as
// ::media{handle="…"}. Four words are enough to stay readable; duplicates get
// a numeric suffix so the mapping is deterministic for a given IMAGES order.
const IMAGE_HANDLES: string[] = (() => {
  const seen = new Map<string, number>();
  return IMAGES.map((photo) => {
    const base = `foto-${slugify(photo.alt).split("-").slice(0, 4).join("-")}`;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base}-${count + 1}`;
  });
})();

export function imageHandle(index: number) {
  return IMAGE_HANDLES[index % IMAGES.length];
}

export interface SeedAvatar {
  email: string;
  pravatarId: number;
  handle: string;
  alt: string;
}

export const AVATARS: SeedAvatar[] = [
  { email: "redaksi@aktualin.com", pravatarId: 45, handle: "avatar-nadia-pramesti", alt: "Nadia Pramesti" },
  { email: "rani@aktualin.com", pravatarId: 47, handle: "avatar-rani-wijaya", alt: "Rani Wijaya" },
  { email: "bagus@aktualin.com", pravatarId: 12, handle: "avatar-bagus-prakoso", alt: "Bagus Prakoso" },
  { email: "dewi@aktualin.com", pravatarId: 32, handle: "avatar-dewi-anggraini", alt: "Dewi Anggraini" },
  { email: "fajar@aktualin.com", pravatarId: 15, handle: "avatar-fajar-nugroho", alt: "Fajar Nugroho" },
  { email: "sinta@aktualin.com", pravatarId: 20, handle: "avatar-sinta-melati", alt: "Sinta Melati" },
];

export interface SeedTopicHero {
  slug: string;
  imageIndex: number;
  handle: string;
}

export const TOPIC_HEROES: SeedTopicHero[] = [
  { slug: "masa-depan", imageIndex: 0, handle: "topik-masa-depan" },
  { slug: "bumi-dan-iklim", imageIndex: 31, handle: "topik-bumi-dan-iklim" },
  { slug: "kesehatan", imageIndex: 2, handle: "topik-kesehatan" },
  { slug: "jelajah", imageIndex: 3, handle: "topik-jelajah" },
];

// One short clip so the seed exercises the video path in the Markdown renderer.
// Committed under prisma/media/ so the upload script never needs ffmpeg.
export interface SeedVideo {
  handle: string;
  file: string;
  posterImageIndex: number;
  alt: string;
  caption: string;
  credit: string;
  durationMs: number;
  width: number;
  height: number;
}

export const VIDEOS: SeedVideo[] = [
  {
    handle: "video-pelabuhan",
    file: "video-pelabuhan.mp4",
    posterImageIndex: 7,
    alt: "Rekaman udara aktivitas bongkar muat kontainer di pelabuhan",
    caption: "Rekaman pendukung laporan ini.",
    credit: "Aktualin/Dok. Redaksi",
    durationMs: 4800,
    width: 960,
    height: 540,
  },
];

export function avatarFor(email: string) {
  return AVATARS.find((avatar) => avatar.email === email) ?? null;
}

export function avatarUrl(pravatarId: number) {
  return `https://i.pravatar.cc/160?img=${pravatarId}`;
}
