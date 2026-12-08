-- Static footer pages: editable long-form copy that is not a news article.

-- CreateEnum
CREATE TYPE "PageStatus" AS ENUM ('DRAFT', 'PUBLISHED');

-- CreateTable
CREATE TABLE "Page" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT,
    "content" TEXT NOT NULL DEFAULT '',
    "contentText" TEXT NOT NULL DEFAULT '',
    "status" "PageStatus" NOT NULL DEFAULT 'DRAFT',
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Page_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Page_slug_key" ON "Page"("slug");

-- CreateIndex
CREATE INDEX "Page_status_publishedAt_idx" ON "Page"("status", "publishedAt");

-- Bootstrap the pages the seeded footer links point at. Editors can rewrite
-- every word from Panel Redaksi > Halaman; inserts are skipped if the slug
-- already exists so a re-run never overwrites real copy.
INSERT INTO "Page" ("id", "slug", "title", "summary", "content", "contentText", "status", "publishedAt", "createdAt", "updatedAt") VALUES
('page_tentang_kami', 'tentang-kami', 'Tentang Kami', 'Siapa di balik Aktualin dan bagaimana kami bekerja.', $md$Aktualin adalah media digital yang menyajikan berita yang jelas, berimbang, dan terpercaya. Kami percaya pembaca berhak mendapatkan informasi yang akurat tanpa harus tenggelam dalam kebisingan.

## Cara kami bekerja

Setiap laporan melewati proses penyuntingan: pengecekan fakta, verifikasi sumber, dan penyuntingan bahasa sebelum diterbitkan. Kami mengutamakan kepentingan publik dan menjalankan prinsip jurnalisme yang bisa dipertanggungjawabkan.

## Nilai kami

- **Akurat** — setiap klaim dicocokkan dengan sumber yang dapat dipercaya.
- **Berimbang** — semua pihak mendapat ruang yang adil.
- **Transparan** — koreksi dilakukan secara terbuka ketika terjadi kesalahan.

Punya pertanyaan atau masukan? Kunjungi halaman [Kontak](/halaman/kontak).$md$, $plain$Aktualin adalah media digital yang menyajikan berita yang jelas, berimbang, dan terpercaya. Kami percaya pembaca berhak mendapatkan informasi yang akurat tanpa harus tenggelam dalam kebisingan. Cara kami bekerja Setiap laporan melewati proses penyuntingan: pengecekan fakta, verifikasi sumber, dan penyuntingan bahasa sebelum diterbitkan. Kami mengutamakan kepentingan publik dan menjalankan prinsip jurnalisme yang bisa dipertanggungjawabkan. Nilai kami Akurat — setiap klaim dicocokkan dengan sumber yang dapat dipercaya. Berimbang — semua pihak mendapat ruang yang adil. Transparan — koreksi dilakukan secara terbuka ketika terjadi kesalahan. Punya pertanyaan atau masukan? Kunjungi halaman Kontak.$plain$, 'PUBLISHED', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('page_redaksi', 'redaksi', 'Redaksi', 'Susunan redaksi dan tanggung jawab editorial Aktualin.', $md$Redaksi Aktualin bekerja dengan prinsip independen dan bebas dari tekanan pihak ketiga.

## Struktur redaksi

- **Pemimpin Redaksi** — bertanggung jawab atas arah pemberitaan dan kepatuhan pada kode etik.
- **Redaktur Pelaksana** — mengoordinasikan produksi harian dan jadwal terbit.
- **Reporter** — meliput, memverifikasi, dan menulis berita.
- **Editor** — memeriksa akurasi, konteks, dan bahasa sebelum terbit.

## Tanggung jawab kami

Kesalahan faktual akan dikoreksi secepat mungkin. Permintaan hak jawab ditangani melalui halaman [Hak Jawab](/halaman/hak-jawab).

Alamat korespondensi redaksi: redaksi@aktualin.com.$md$, $plain$Redaksi Aktualin bekerja dengan prinsip independen dan bebas dari tekanan pihak ketiga. Struktur redaksi Pemimpin Redaksi — bertanggung jawab atas arah pemberitaan dan kepatuhan pada kode etik. Redaktur Pelaksana — mengoordinasikan produksi harian dan jadwal terbit. Reporter — meliput, memverifikasi, dan menulis berita. Editor — memeriksa akurasi, konteks, dan bahasa sebelum terbit. Tanggung jawab kami Kesalahan faktual akan dikoreksi secepat mungkin. Permintaan hak jawab ditangani melalui halaman Hak Jawab. Alamat korespondensi redaksi: redaksi@aktualin.com.$plain$, 'PUBLISHED', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('page_pedoman_media_siber', 'pedoman-media-siber', 'Pedoman Media Siber', 'Prinsip pemberitaan yang kami pegang di ruang digital.', $md$Aktualin menjalankan pemberitaan siber dengan menjunjung tinggi etika, akurasi, dan kepentingan publik.

## Prinsip

1. **Verifikasi sebelum publikasi.** Rumor dan informasi tanpa sumber yang jelas tidak diterbitkan sebagai berita.
2. **Pemisahan fakta dan opini.** Opini selalu diberi label dan dipisahkan dari laporan faktual.
3. **Perlindungan sumber.** Identitas narasumber dilindungi sesuai kesepakatan.
4. **Koreksi terbuka.** Kesalahan diperbaiki secara transparan, bukan dihapus diam-diam.
5. **Konten berbayar.** Materi yang bekerja sama dengan pihak lain diberi penanda jelas.

## Hak jawab dan koreksi

Setiap pihak yang merasa dirugikan dapat mengajukan hak jawab. Kami akan meninjau dan menanggapinya dalam waktu yang wajar.$md$, $plain$Aktualin menjalankan pemberitaan siber dengan menjunjung tinggi etika, akurasi, dan kepentingan publik. Prinsip Verifikasi sebelum publikasi. Rumor dan informasi tanpa sumber yang jelas tidak diterbitkan sebagai berita. Pemisahan fakta dan opini. Opini selalu diberi label dan dipisahkan dari laporan faktual. Perlindungan sumber. Identitas narasumber dilindungi sesuai kesepakatan. Koreksi terbuka. Kesalahan diperbaiki secara transparan, bukan dihapus diam-diam. Konten berbayar. Materi yang bekerja sama dengan pihak lain diberi penanda jelas. Hak jawab dan koreksi Setiap pihak yang merasa dirugikan dapat mengajukan hak jawab. Kami akan meninjau dan menanggapinya dalam waktu yang wajar.$plain$, 'PUBLISHED', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('page_karier', 'karier', 'Karier', 'Peluang bergabung dengan tim Aktualin.', $md$Kami mencari orang-orang yang percaya bahwa jurnalisme yang baik bisa membuat publik lebih paham.

## Posisi yang dibuka

Kami secara berkala membuka posisi untuk reporter, editor, dan desainer produk. Kirimkan portofolio dan surat perkenalan singkat ke karier@aktualin.com.

## Yang kami tawarkan

- Lingkungan kerja yang menghargai akurasi dan rasa ingin tahu.
- Kesempatan belajar langsung dari redaksi berpengalaman.
- Fleksibilitas kerja dengan tanggung jawab yang jelas.

Kami meninjau setiap lamaran dan menghubungi kandidat yang sesuai.$md$, $plain$Kami mencari orang-orang yang percaya bahwa jurnalisme yang baik bisa membuat publik lebih paham. Posisi yang dibuka Kami secara berkala membuka posisi untuk reporter, editor, dan desainer produk. Kirimkan portofolio dan surat perkenalan singkat ke karier@aktualin.com. Yang kami tawarkan Lingkungan kerja yang menghargai akurasi dan rasa ingin tahu. Kesempatan belajar langsung dari redaksi berpengalaman. Fleksibilitas kerja dengan tanggung jawab yang jelas. Kami meninjau setiap lamaran dan menghubungi kandidat yang sesuai.$plain$, 'PUBLISHED', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('page_kontak', 'kontak', 'Kontak', 'Hubungi redaksi, iklan, dan tim dukungan Aktualin.', $md$Kami senang mendengar dari pembaca.

## Redaksi

Untuk masukan berita, koreksi, atau hak jawab: redaksi@aktualin.com

## Iklan dan kerja sama

Untuk peluang iklan dan kemitraan: iklan@aktualin.com

## Dukungan pembaca

Kendala langganan atau akun: dukungan@aktualin.com

Kami berusaha membalas setiap pesan dalam 1–2 hari kerja.$md$, $plain$Kami senang mendengar dari pembaca. Redaksi Untuk masukan berita, koreksi, atau hak jawab: redaksi@aktualin.com Iklan dan kerja sama Untuk peluang iklan dan kemitraan: iklan@aktualin.com Dukungan pembaca Kendala langganan atau akun: dukungan@aktualin.com Kami berusaha membalas setiap pesan dalam 1–2 hari kerja.$plain$, 'PUBLISHED', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('page_kirim_tip_berita', 'kirim-tip-berita', 'Kirim Tip Berita', 'Punya informasi penting? Bantu kami meliputnya.', $md$Tip dari pembaca sering menjadi awal laporan penting.

## Cara mengirim

Kirim pesan ke tip@aktualin.com dengan subjek yang jelas. Sertakan dokumen, tautan, atau foto pendukung bila ada.

## Kerahasiaan

Identitas pengirim tip dilindungi. Kami tidak akan mempublikasikan nama atau kontak Anda tanpa izin, kecuali diwajibkan hukum.

## Yang perlu diperhatikan

- Pastikan informasi dapat diverifikasi.
- Jangan mengirim data sensitif melalui kanal yang tidak aman.
- Beri tahu kami bila Anda ingin tetap anonim.

Tim redaksi akan meninjau setiap tip yang masuk.$md$, $plain$Tip dari pembaca sering menjadi awal laporan penting. Cara mengirim Kirim pesan ke tip@aktualin.com dengan subjek yang jelas. Sertakan dokumen, tautan, atau foto pendukung bila ada. Kerahasiaan Identitas pengirim tip dilindungi. Kami tidak akan mempublikasikan nama atau kontak Anda tanpa izin, kecuali diwajibkan hukum. Yang perlu diperhatikan Pastikan informasi dapat diverifikasi. Jangan mengirim data sensitif melalui kanal yang tidak aman. Beri tahu kami bila Anda ingin tetap anonim. Tim redaksi akan meninjau setiap tip yang masuk.$plain$, 'PUBLISHED', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('page_pasang_iklan', 'pasang-iklan', 'Pasang Iklan', 'Jangkau pembaca Aktualin dengan iklan yang relevan.', $md$Aktualin menawarkan ruang iklan yang jelas, tidak mengganggu pengalaman membaca, dan terukur.

## Format yang tersedia

- Banner tampilan di halaman artikel dan kategori.
- Konten bersponsor dengan penanda yang jelas.
- Kerja sama kampanye dan liputan khusus.

## Ajukan penawaran

Kirim ringkasan kebutuhan Anda ke iklan@aktualin.com. Sertakan tujuan kampanye, durasi, dan perkiraan anggaran. Tim kami akan mengirimkan media kit dan penawaran.

Semua materi iklan ditinjau agar sesuai kebijakan editorial kami.$md$, $plain$Aktualin menawarkan ruang iklan yang jelas, tidak mengganggu pengalaman membaca, dan terukur. Format yang tersedia Banner tampilan di halaman artikel dan kategori. Konten bersponsor dengan penanda yang jelas. Kerja sama kampanye dan liputan khusus. Ajukan penawaran Kirim ringkasan kebutuhan Anda ke iklan@aktualin.com. Sertakan tujuan kampanye, durasi, dan perkiraan anggaran. Tim kami akan mengirimkan media kit dan penawaran. Semua materi iklan ditinjau agar sesuai kebijakan editorial kami.$plain$, 'PUBLISHED', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('page_berlangganan', 'berlangganan', 'Berlangganan', 'Dapatkan ringkasan berita penting langsung dari Aktualin.', $md$Berlangganan untuk menerima pilihan berita terpenting tanpa perlu memantau situs sepanjang hari.

## Apa yang Anda dapatkan

- Ringkasan harian berisi berita utama dan konteksnya.
- Pemberitahuan peristiwa penting yang sedang berkembang.
- Akses lebih awal ke liputan khusus.

## Cara berlangganan

Masukkan alamat email Anda pada formulir yang tersedia, lalu konfirmasi melalui tautan yang kami kirim. Anda dapat berhenti berlangganan kapan saja.

Kami tidak menjual alamat email Anda kepada pihak lain.$md$, $plain$Berlangganan untuk menerima pilihan berita terpenting tanpa perlu memantau situs sepanjang hari. Apa yang Anda dapatkan Ringkasan harian berisi berita utama dan konteksnya. Pemberitahuan peristiwa penting yang sedang berkembang. Akses lebih awal ke liputan khusus. Cara berlangganan Masukkan alamat email Anda pada formulir yang tersedia, lalu konfirmasi melalui tautan yang kami kirim. Anda dapat berhenti berlangganan kapan saja. Kami tidak menjual alamat email Anda kepada pihak lain.$plain$, 'PUBLISHED', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('page_kebijakan_privasi', 'kebijakan-privasi', 'Kebijakan Privasi', 'Bagaimana Aktualin mengumpulkan, menggunakan, dan melindungi data Anda.', $md$Kebijakan ini menjelaskan data apa yang kami kumpulkan saat Anda menggunakan Aktualin dan bagaimana data tersebut digunakan.

## Data yang kami kumpulkan

- Data yang Anda berikan, seperti alamat email saat berlangganan atau menghubungi redaksi.
- Data teknis seperti jenis peramban, perangkat, dan halaman yang dikunjungi.
- Data interaksi, misalnya artikel yang dibaca dan preferensi tampilan.

## Penggunaan data

Kami menggunakan data untuk menyajikan konten, meningkatkan layanan, mengukur performa, dan mengirim ringkasan berita bila Anda berlangganan.

## Berbagi data

Kami tidak menjual data pribadi. Data hanya dibagikan kepada penyedia layanan yang membantu operasional situs, dengan kewajiban menjaga kerahasiaan.

## Hak Anda

Anda dapat meminta akses, koreksi, atau penghapusan data dengan menghubungi privasi@aktualin.com.

Kebijakan ini dapat diperbarui; perubahan penting akan diumumkan di situs.$md$, $plain$Kebijakan ini menjelaskan data apa yang kami kumpulkan saat Anda menggunakan Aktualin dan bagaimana data tersebut digunakan. Data yang kami kumpulkan Data yang Anda berikan, seperti alamat email saat berlangganan atau menghubungi redaksi. Data teknis seperti jenis peramban, perangkat, dan halaman yang dikunjungi. Data interaksi, misalnya artikel yang dibaca dan preferensi tampilan. Penggunaan data Kami menggunakan data untuk menyajikan konten, meningkatkan layanan, mengukur performa, dan mengirim ringkasan berita bila Anda berlangganan. Berbagi data Kami tidak menjual data pribadi. Data hanya dibagikan kepada penyedia layanan yang membantu operasional situs, dengan kewajiban menjaga kerahasiaan. Hak Anda Anda dapat meminta akses, koreksi, atau penghapusan data dengan menghubungi privasi@aktualin.com. Kebijakan ini dapat diperbarui; perubahan penting akan diumumkan di situs.$plain$, 'PUBLISHED', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('page_syarat_ketentuan', 'syarat-ketentuan', 'Syarat & Ketentuan', 'Aturan penggunaan situs dan layanan Aktualin.', $md$Dengan mengakses Aktualin, Anda menyetujui syarat dan ketentuan berikut.

## Penggunaan situs

- Anda boleh membaca, membagikan tautan, dan mengutip sebagian konten dengan mencantumkan sumber.
- Anda tidak boleh menyalin seluruh karya secara massal tanpa izin.
- Anda tidak boleh menggunakan situs untuk aktivitas ilegal atau mengganggu layanan.

## Konten pengguna

Komentar dan kiriman pembaca harus menghormati orang lain. Kami berhak menyembunyikan atau menghapus konten yang melanggar aturan.

## Kekayaan intelektual

Teks, foto, video, dan logo Aktualin dilindungi hukum. Penggunaan komersial memerlukan izin tertulis.

## Batasan tanggung jawab

Kami berupaya menyajikan informasi yang akurat, tetapi tidak menjamin situs selalu bebas kesalahan. Tautan eksternal berada di luar kendali kami.

Pertanyaan tentang ketentuan ini dapat dikirim ke redaksi@aktualin.com.$md$, $plain$Dengan mengakses Aktualin, Anda menyetujui syarat dan ketentuan berikut. Penggunaan situs Anda boleh membaca, membagikan tautan, dan mengutip sebagian konten dengan mencantumkan sumber. Anda tidak boleh menyalin seluruh karya secara massal tanpa izin. Anda tidak boleh menggunakan situs untuk aktivitas ilegal atau mengganggu layanan. Konten pengguna Komentar dan kiriman pembaca harus menghormati orang lain. Kami berhak menyembunyikan atau menghapus konten yang melanggar aturan. Kekayaan intelektual Teks, foto, video, dan logo Aktualin dilindungi hukum. Penggunaan komersial memerlukan izin tertulis. Batasan tanggung jawab Kami berupaya menyajikan informasi yang akurat, tetapi tidak menjamin situs selalu bebas kesalahan. Tautan eksternal berada di luar kendali kami. Pertanyaan tentang ketentuan ini dapat dikirim ke redaksi@aktualin.com.$plain$, 'PUBLISHED', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('page_kebijakan_kuki', 'kebijakan-kuki', 'Kebijakan Kuki', 'Cara Aktualin menggunakan kuki dan pilihan Anda.', $md$Kuki adalah berkas kecil yang disimpan di peramban untuk membantu situs bekerja dan memahami cara pembaca menggunakannya.

## Jenis kuki yang kami gunakan

- **Kuki penting** — menjaga sesi, keamanan, dan preferensi dasar. Tanpa kuki ini situs tidak berfungsi dengan baik.
- **Kuki analitik** — membantu kami memahami halaman mana yang banyak dibaca dan bagaimana pembaca berpindah antarhalaman.
- **Kuki preferensi** — mengingat pengaturan seperti tema terang atau gelap.

## Mengelola kuki

Anda dapat menghapus atau memblokir kuki melalui pengaturan peramban. Memblokir kuki penting dapat mengganggu sebagian fitur situs.

Dengan terus menggunakan situs, Anda menyetujui penggunaan kuki sesuai kebijakan ini.$md$, $plain$Kuki adalah berkas kecil yang disimpan di peramban untuk membantu situs bekerja dan memahami cara pembaca menggunakannya. Jenis kuki yang kami gunakan Kuki penting — menjaga sesi, keamanan, dan preferensi dasar. Tanpa kuki ini situs tidak berfungsi dengan baik. Kuki analitik — membantu kami memahami halaman mana yang banyak dibaca dan bagaimana pembaca berpindah antarhalaman. Kuki preferensi — mengingat pengaturan seperti tema terang atau gelap. Mengelola kuki Anda dapat menghapus atau memblokir kuki melalui pengaturan peramban. Memblokir kuki penting dapat mengganggu sebagian fitur situs. Dengan terus menggunakan situs, Anda menyetujui penggunaan kuki sesuai kebijakan ini.$plain$, 'PUBLISHED', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('page_hak_jawab', 'hak-jawab', 'Hak Jawab', 'Mekanisme bagi pihak yang merasa dirugikan oleh pemberitaan kami.', $md$Aktualin menghormati hak setiap pihak untuk menanggapi pemberitaan yang menyangkut dirinya.

## Mengajukan hak jawab

Kirim permintaan ke redaksi@aktualin.com dengan menyertakan:

- Tautan artikel yang dimaksud.
- Bagian yang dianggap tidak akurat atau merugikan.
- Penjelasan dan bukti pendukung.
- Identitas serta kontak yang dapat dihubungi.

## Proses penanganan

Redaksi akan meninjau permintaan, memverifikasi bukti, dan menghubungi Anda untuk klarifikasi. Bila terbukti ada kesalahan, kami akan menerbitkan koreksi atau memuat hak jawab.

## Batas waktu

Kami berusaha memberi tanggapan awal dalam 3 hari kerja sejak permintaan diterima secara lengkap.$md$, $plain$Aktualin menghormati hak setiap pihak untuk menanggapi pemberitaan yang menyangkut dirinya. Mengajukan hak jawab Kirim permintaan ke redaksi@aktualin.com dengan menyertakan: Tautan artikel yang dimaksud. Bagian yang dianggap tidak akurat atau merugikan. Penjelasan dan bukti pendukung. Identitas serta kontak yang dapat dihubungi. Proses penanganan Redaksi akan meninjau permintaan, memverifikasi bukti, dan menghubungi Anda untuk klarifikasi. Bila terbukti ada kesalahan, kami akan menerbitkan koreksi atau memuat hak jawab. Batas waktu Kami berusaha memberi tanggapan awal dalam 3 hari kerja sejak permintaan diterima secara lengkap.$plain$, 'PUBLISHED', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("slug") DO NOTHING;

-- Point the seeded footer links at their pages. Only bare "/" placeholders are
-- rewritten, so a destination an editor already set is never overwritten.
UPDATE "LinkItem" AS li
SET "href" = '/halaman/' || p."slug"
FROM "Page" AS p
WHERE li."href" = '/'
  AND li."label" = p."title"
  AND li."groupId" IN (SELECT "id" FROM "LinkGroup" WHERE "placement" = 'FOOTER');
