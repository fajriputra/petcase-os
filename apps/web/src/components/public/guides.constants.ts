import type { BadgeTone } from '@/components/ui/panel';
import type { SelectOption } from '@/components/ui/select.types';
import { resolveApiMediaUrl } from '@/lib/media-url';
import type {
  GuideAuthorType,
  GuideModerationStatus,
  GuideReportReason,
  GuideSpeciesTag,
  PetCareGuide,
} from './guides.types';

export const GUIDE_AUTHOR_TYPE_FILTERS: ReadonlyArray<{
  readonly value: 'ALL' | GuideAuthorType;
  readonly label: string;
}> = [
  { value: 'ALL', label: 'Semua' },
  { value: 'BUSINESS', label: 'Dokter & Mitra Bisnis' },
  { value: 'PLATFORM', label: 'Resmi Pawsnora' },
  { value: 'PET_PARENT', label: 'Pemilik Anabul' },
];

export const GUIDE_SPECIES_LABELS: Readonly<Record<GuideSpeciesTag, string>> = {
  ALL: 'Semua Hewan',
  CAT: 'Kucing',
  DOG: 'Anjing',
  BIRD: 'Burung',
  RABBIT: 'Kelinci',
  EXOTIC: 'Eksotis',
};

export const GUIDE_SPECIES_OPTIONS: readonly SelectOption<GuideSpeciesTag>[] = [
  { value: 'ALL', label: 'Semua Hewan' },
  { value: 'CAT', label: 'Kucing' },
  { value: 'DOG', label: 'Anjing' },
  { value: 'BIRD', label: 'Burung' },
  { value: 'RABBIT', label: 'Kelinci' },
  { value: 'EXOTIC', label: 'Eksotis' },
];

export const GUIDE_SORT_OPTIONS: ReadonlyArray<{
  readonly value: 'latest' | 'popular';
  readonly label: string;
}> = [
  { value: 'latest', label: 'Terbaru' },
  { value: 'popular', label: 'Populer' },
];

export const GUIDE_REPORT_REASON_OPTIONS: ReadonlyArray<{
  readonly value: GuideReportReason;
  readonly label: string;
  readonly description: string;
}> = [
  {
    value: 'MISINFORMASI_MEDIS',
    label: 'Misinformasi Medis',
    description:
      'Berisi saran kesehatan hewan yang keliru atau berisiko membahayakan keselamatan anabul.',
  },
  {
    value: 'SPAM_PROMOSI',
    label: 'Spam atau Promosi Berlebihan',
    description: 'Artikel berupa iklan berulang, tautan mencurigakan, atau promosi tidak relevan.',
  },
  {
    value: 'KONTEN_TIDAK_PANTAS',
    label: 'Konten Tidak Pantas',
    description: 'Mengandung bahasa kasar, kekerasan terhadap hewan, atau materi sensitif.',
  },
  {
    value: 'PLAGIARISME',
    label: 'Plagiarisme / Pelanggaran Hak Cipta',
    description: 'Menyalin tulisan atau foto milik pihak lain tanpa izin.',
  },
  {
    value: 'LAINNYA',
    label: 'Alasan Lainnya',
    description: 'Masalah lain yang perlu ditinjau oleh tim moderasi Pawsnora.',
  },
];

export const PET_PARENT_ALLOWED_CATEGORIES: readonly string[] = [
  'Cerita & Pengalaman',
  'Tips Harian',
  'Review & Rekomendasi',
  'Grooming',
  'Pet Hotel',
  'Nutrisi',
];

export const GUIDE_MODERATION_STATUS_META: Readonly<
  Record<GuideModerationStatus, { readonly label: string; readonly tone: BadgeTone }>
> = {
  DRAFT: { label: 'Draf', tone: 'neutral' },
  PENDING_REVIEW: { label: 'Menunggu Moderasi', tone: 'warn' },
  PUBLISHED: { label: 'Terbit', tone: 'ok' },
  REJECTED: { label: 'Perlu Revisi', tone: 'danger' },
};

export function getSpeciesLabel(tag?: string | null): string {
  const key = (tag ?? 'ALL').trim().toUpperCase() as GuideSpeciesTag;
  return GUIDE_SPECIES_LABELS[key] ?? 'Semua Hewan';
}

export function getModerationStatusMeta(status?: string | null): {
  label: string;
  tone: BadgeTone;
} {
  const key = (status ?? 'DRAFT').trim().toUpperCase() as GuideModerationStatus;
  return GUIDE_MODERATION_STATUS_META[key] ?? GUIDE_MODERATION_STATUS_META.DRAFT;
}

const SAFE_GUIDE_URL_RE = /^(\/(?![/\\])[^\s\\]*|https:\/\/[^\s\\]+)$/i;

export function resolveSafeGuideUrl(raw: string | null | undefined): string | null {
  const trimmed = (raw ?? '').trim();
  if (!trimmed || !SAFE_GUIDE_URL_RE.test(trimmed)) return null;
  if (trimmed.startsWith('/api/')) {
    return resolveApiMediaUrl(trimmed);
  }
  return trimmed;
}

export const PET_CARE_GUIDES: readonly PetCareGuide[] = [
  {
    slug: 'jadwal-vaksinasi-kucing-dan-anjing-indonesia',
    title: 'Jadwal Vaksinasi Lengkap Kucing & Anjing di Indonesia (Update Terbaru)',
    summary:
      'Panduan lengkap usia ideal vaksin F3/F4/Rabies untuk kucing serta DHPPiL/Rabies untuk anjing, persiapan sebelum ke klinik hewan, dan cara memantau booster digital.',
    category: 'Vaksinasi',
    readingMinutes: 6,
    publishedAt: '2026-06-01',
    updatedAt: '2026-12-20',
    targetDiscoverHref: '/discover?business_type=VETERINARY_CLINIC',
    targetDiscoverLabel: 'Cari Klinik Hewan untuk Vaksinasi',
    recommendedBusinessType: 'VETERINARY_CLINIC',
    keywords: [
      'jadwal vaksin kucing',
      'jadwal vaksin anjing',
      'vaksin f3 f4 rabies',
      'klinik hewan vaksinasi terdekat',
    ],
    sections: [
      {
        heading: 'Mengapa Vaksinasi Rutin Wajib Bagi Anabul?',
        paragraphs: [
          'Penyakit virus seperti Panleukopenia pada kucing atau Parvovirus dan Distemper pada anjing sangat menular bahkan untuk hewan yang 100% tinggal di dalam rumah—virus dapat terbawa melalui alas kaki, pakaian, atau barang paket.',
          'Vaksinasi membantu sistem imun anabul membentuk antibodi pelindung sehingga risiko fatal dapat ditekan drastis.',
        ],
      },
      {
        heading: 'Jadwal Vaksinasi Kucing (Kitten hingga Dewasa)',
        paragraphs: [
          'Pastikan anak kucing sudah disapih, berat badan minimal 800 gram, sehat tanpa demam/diare, dan sudah diberi obat cacing 5–7 hari sebelum jadwal suntik pertama.',
        ],
        checklist: [
          'Usia 8–9 minggu: Vaksin F3 (FVRCP — Rhinotracheitis, Calicivirus, Panleukopenia).',
          'Usia 12–13 minggu: Vaksin F4 (Booster F3 + Chlamydia).',
          'Usia 16 minggu: Vaksin Rabies (wajib terutama untuk perjalanan & keamanan rumah).',
          'Usia 1 tahun & setiap tahun berikutnya: Booster tahunan F4 + Rabies sesuai saran dokter hewan.',
        ],
      },
      {
        heading: 'Jadwal Vaksinasi Anjing (Puppy hingga Dewasa)',
        paragraphs: [
          'Anak anjing membutuhkan serial vaksinasi bertahap karena antibodi bawaan induk akan menurun pada usia 6–14 minggu.',
        ],
        checklist: [
          'Usia 6–8 minggu: Vaksin awal (DP atau DHPPi) untuk Distemper & Parvovirus.',
          'Usia 10–12 minggu: Vaksin DHPPi + L (tambah perlindungan Leptospirosis).',
          'Usia 14–16 minggu: Booster DHPPiL + Vaksin Rabies.',
          'Tahunan: Booster komprehensif + evaluasi vaksin Bordetella (Kennel Cough) bila sering grooming atau boarding.',
        ],
      },
      {
        heading: 'Pantau Sertifikat & Pengingat Booster Lewat Pawsnora',
        paragraphs: [
          'Ketika vaksinasi dilakukan di klinik hewan mitra Pawsnora, nomor batch vaksin, nama dokter hewan, dan tanggal jatuh tempo booster otomatis tercatat di Buku Kesehatan Digital (Portal Anabul) dan diingatkan melalui WhatsApp.',
        ],
      },
    ],
    faqs: [
      {
        question: 'Bolehkah kucing atau anjing dimandikan setelah divaksin?',
        answer:
          'Sebaiknya tunda mandi atau grooming minimal 7 hari setelah vaksinasi agar tubuh anabul fokus membentuk antibodi dan terhindar dari stres dingin.',
      },
      {
        question: 'Apa yang harus dilakukan jika jadwal booster terlambat beberapa minggu?',
        answer:
          'Segera jadwalkan kunjungan ke dokter hewan. Dokter akan menilai apakah cukup satu kali booster atau perlu pengulangan seri berdasarkan jarak keterlambatan.',
      },
    ],
  },
  {
    slug: 'tanda-darurat-hewan-harus-ke-igd-24-jam',
    title: '7 Tanda Darurat Kucing & Anjing Harus Segera Dibawa ke IGD Hewan 24 Jam',
    summary:
      'Kenali gejala kritis yang tidak boleh ditunda sampai besok pagi, langkah pertolongan pertama saat di perjalanan, dan cara menemukan IGD hewan siaga terdekat.',
    category: 'Darurat IGD',
    readingMinutes: 5,
    publishedAt: '2026-06-15',
    updatedAt: '2026-12-20',
    targetDiscoverHref: '/emergency',
    targetDiscoverLabel: 'Buka Pencari IGD Hewan 24 Jam',
    recommendedBusinessType: 'ANIMAL_HOSPITAL',
    keywords: [
      'igd hewan 24 jam terdekat',
      'klinik hewan darurat',
      'kucing susah pipis darurat',
      'anjing kejang pertolongan pertama',
    ],
    sections: [
      {
        heading: 'Gejala Kritis yang Tidak Boleh Ditunda',
        paragraphs: [
          'Kucing dan anjing memiliki naluri menyembunyikan rasa sakit. Ketika gejala fisik tampak jelas, kondisi sering kali sudah memasuki fase akut yang memerlukan penanganan dokter hewan IGD segera.',
        ],
        checklist: [
          'Sesak napas, napas terengah-engah dengan mulut terbuka pada kucing, atau gusi pucat/kebiruan.',
          'Kucing jantan bolak-balik ke kotak pasir namun tidak keluar urine (indikasi obstruksi saluran kemih fatal dalam 24–48 jam).',
          'Kejang berulang lebih dari 2 menit atau pingsan mendadak.',
          'Perut membesar keras mendadak disertai muntah kosong pada anjing ras besar (indikasi GDV / lambung terpuntir).',
          'Muntah atau diare berdarah hebat dengan tubuh lemas ekstrem.',
          'Keracunan (cokelat, anggur, parasetamol, pembasmi serangga, tanaman lili) atau trauma kecelakaan.',
          'Induk melahirkan namun mengejan kuat >30 menit tanpa bayi lahir.',
        ],
      },
      {
        heading: 'Langkah Aman Sebelum Berangkat ke Rumah Sakit Hewan',
        paragraphs: [
          'Gunakan fitur IGD 24 Jam di Pawsnora untuk melihat jarak terdekat dan langsung tekan tombol Hubungi agar tim jaga menyiapkan oksigen atau ruang triase sebelum Anda tiba.',
          'Bawa kemasan obat/racun yang diduga tertelan, jaga anabul tetap hangat di dalam pet carrier stabil, dan jangan memaksakan pemberian obat manusia atau susu/minyak secara oral.',
        ],
      },
    ],
    faqs: [
      {
        question: 'Apakah parasetamol manusia aman diberikan saat kucing demam?',
        answer:
          'Sangat berbahaya dan dapat menyebabkan keracunan hati akut hingga kematian pada kucing. Jangan pernah memberikan obat manusia tanpa instruksi dokter hewan.',
      },
      {
        question: 'Bagaimana cara memastikan IGD benar-benar buka tengah malam?',
        answer:
          'Gunakan halaman IGD 24 Jam di Pawsnora untuk memfilter klinik bertanda Siaga IGD & 24 Jam, lalu telepon nomor cabang terlebih dahulu saat berangkat.',
      },
    ],
  },
  {
    slug: 'tips-memilih-salon-grooming-hewan-aman-higienis',
    title: 'Cara Memilih Salon Grooming Kucing & Anjing yang Aman, Bersih & Minim Stres',
    summary:
      'Checklist standar kebersihan alat, penanganan kulit sensitif/jamur, hingga pentingnya sistem booking slot anti-tumpuk agar anabul tetap nyaman saat grooming.',
    category: 'Grooming',
    readingMinutes: 5,
    publishedAt: '2026-07-02',
    updatedAt: '2026-12-20',
    targetDiscoverHref: '/discover?q=grooming',
    targetDiscoverLabel: 'Cari Salon Grooming Terdekat',
    recommendedBusinessType: 'PETSHOP',
    keywords: [
      'grooming kucing terdekat',
      'grooming anjing aman',
      'mandi jamur kucing',
      'booking salon grooming hewan',
    ],
    sections: [
      {
        heading: '5 Standar Salon Grooming Berkualitas',
        paragraphs: [
          'Grooming bukan sekadar membuat bulu wangi, melainkan pemeriksaan berkala kebersihan telinga, kuku, kutu, dan kesehatan kulit anabul.',
        ],
        checklist: [
          'Sterilisasi sisir, gunting, clipper, dan handuk untuk setiap hewan guna mencegah penularan jamur (ringworm) & kutu.',
          'Pemisahan area tunggu atau jadwal antara kucing dan anjing untuk menekan tingkat stres.',
          'Tersedia pilihan sampo hipoalergenik, anti-jamur, dan anti-kutu yang jelas formulanya.',
          'Pemeriksaan pra-grooming (suhu, kondisi kulit, luka, bulu kusut) dicatat sebelum mandi dimulai.',
          'Sistem booking jadwal terstruktur sehingga anabul tidak perlu menunggu terlalu lama di dalam kandang pengering.',
        ],
      },
      {
        heading: 'Frekuensi Grooming Ideal untuk Kucing & Anjing',
        paragraphs: [
          'Kucing berbulu pendek umumnya cukup mandi 4–6 minggu sekali, sementara kucing bulu panjang (Persia/Himalaya) idealnya setiap 2–4 minggu sekali diselingi penyisiran rutin di rumah.',
          'Anjing dengan aktivitas luar ruangan atau bulu tebal (Poodle, Shih Tzu, Pomeranian, Golden Retriever) idealnya grooming 2–4 minggu sekali termasuk trimming area mata dan telapak kaki.',
        ],
      },
    ],
    faqs: [
      {
        question: 'Kapan anabul sebaiknya menunda jadwal grooming?',
        answer:
          'Tunda grooming jika anabul sedang demam, flu berat, diare, memiliki luka operasi belum kering, atau baru saja divaksin dalam 7 hari terakhir.',
      },
    ],
  },
  {
    slug: 'checklist-persiapan-titip-anabul-di-pet-hotel',
    title: 'Checklist Persiapan Menitipkan Anabul di Pet Hotel Saat Mudik atau Dinas',
    summary:
      'Panduan memilih pet hotel terpercaya dengan pemisahan kamar sehat dari rawat inap, persiapan pakan pribadi, syarat vaksin, dan pemantauan update foto harian.',
    category: 'Pet Hotel',
    readingMinutes: 6,
    publishedAt: '2026-07-18',
    updatedAt: '2026-12-20',
    targetDiscoverHref: '/discover?q=hotel',
    targetDiscoverLabel: 'Cari Pet Hotel & Boarding Terdekat',
    recommendedBusinessType: 'PETSHOP',
    keywords: [
      'pet hotel terdekat',
      'penitipan kucing aman',
      'boarding anjing harian',
      'syarat titip hewan di pet hotel',
    ],
    sections: [
      {
        heading: 'Hal Wajib Dicek Sebelum Booking Kamar Pet Hotel',
        paragraphs: [
          'Lonjakan reservasi saat libur panjang membuat banyak pet hotel penuh jauh hari. Pastikan Anda mengecek foto ruang kamar asli dan ulasan terverifikasi pelanggan sebelum membayar DP.',
        ],
        checklist: [
          'Kamar boarding hewan sehat terpisah total dari ruang isolasi atau rawat inap klinis.',
          'Syarat wajib bebas kutu/jamur dan status vaksinasi aktif demi melindungi semua penghuni hotel.',
          'Ventilasi ruangan baik, suhu stabil, dan jadwal pembersihan litter box / kandang minimal 2 kali sehari.',
          'Tersedia laporan update foto/video harian serta catatan makan, minum, dan buang air.',
        ],
      },
      {
        heading: 'Barang yang Sebaiknya Dibawa dari Rumah',
        paragraphs: [
          'Bawa pakan harian yang biasa dikonsumsi anabul (untuk mencegah diare akibat pergantian pakan mendadak), mainan atau selimut beraroma rumah agar tidak cemas, serta catatan dosis vitamin atau alergi.',
        ],
      },
    ],
    faqs: [
      {
        question: 'Berapa hari sebelumnya sebaiknya booking pet hotel untuk musim liburan?',
        answer:
          'Disarankan 2–4 minggu sebelum tanggal keberangkatan, terutama untuk tipe VIP Cat Suite atau kamar anjing ras besar yang jumlahnya terbatas.',
      },
    ],
  },
  {
    slug: 'panduan-memilih-pakan-kucing-dan-anjing-berdasarkan-usia',
    title: 'Panduan Memilih Pakan Kucing & Anjing Sesuai Usia, Ras & Kondisi Kesehatan',
    summary:
      'Cara membaca label nutrisi, memilih pakan kitten/puppy hingga senior, pentingnya stok pakan segar (FEFO), serta aturan transisi pakan 7 hari anti-diare.',
    category: 'Nutrisi',
    readingMinutes: 5,
    publishedAt: '2026-08-05',
    updatedAt: '2026-12-20',
    targetDiscoverHref: '/discover/products',
    targetDiscoverLabel: 'Belanja Pakan Asli dari Petshop Mitra',
    recommendedBusinessType: 'PETSHOP',
    keywords: [
      'pakan kucing terbaik',
      'pakan anjing sesuai usia',
      'transisi pakan kucing',
      'belanja pakan petshop online',
    ],
    sections: [
      {
        heading: 'Sesuaikan Formula Pakan dengan Tahap Kehidupan (Life Stage)',
        paragraphs: [
          'Kebutuhan protein, kalsium, taurin, dan kalori berubah signifikan sejak masa pertumbuhan hingga usia senior. Kucing adalah karnivora obligat yang mutlak membutuhkan asupan taurin dan protein hewani tinggi.',
        ],
        checklist: [
          'Kitten & Puppy (<1 tahun): Kalori tinggi, DHA untuk perkembangan otak, dan ukuran kibble kecil.',
          'Adult (1–7 tahun): Nutrisi seimbang; pilih formula khusus indoor/steril jika anabul kurang aktif untuk mencegah obesitas.',
          'Senior (>7 tahun): Protein mudah cerna, dukungan sendi (glukosamin/kondroitin), dan kadar fosfor terkontrol.',
          'Kondisi Khusus (Urinary, Renal, Gastrointestinal, Hypoallergenic): Wajib berdasarkan rekomendasi dokter hewan.',
        ],
      },
      {
        heading: 'Aturan Transisi Pakan 7 Hari Anti-Sakit Perut',
        paragraphs: [
          'Jangan mengganti merek pakan secara mendadak dalam satu hari. Campurkan 25% pakan baru pada hari 1–2, 50% pada hari 3–4, 75% pada hari 5–6, hingga 100% di hari ke-7 sambil memantau konsistensi feses.',
          'Pastikan selalu membeli dari petshop terpercaya yang mengelola rotasi kedaluwarsa FEFO seperti mitra Pawsnora agar pakan selalu segar dan tersegel asli.',
        ],
      },
    ],
    faqs: [
      {
        question: 'Lebih baik pakan kering (dry food) atau pakan basah (wet food)?',
        answer:
          'Kombinasi keduanya (mixed feeding) sangat baik terutama untuk kucing agar asupan cairan hariannya tercukupi dan risiko gangguan saluran kemih berkurang.',
      },
    ],
  },
  {
    slug: 'manfaat-sterilisasi-kucing-dan-anjing-serta-perawatan-pasca-operasi',
    title: 'Manfaat Sterilisasi (Kebiri/Spay) Anabul & Panduan Perawatan Pasca-Operasi',
    summary:
      'Usia tepat untuk sterilisasi, pemeriksaan pra-anestesi yang aman di klinik hewan, hingga tips pemulihan 7–10 hari di rumah agar luka cepat kering.',
    category: 'Klinis',
    readingMinutes: 6,
    publishedAt: '2026-09-01',
    updatedAt: '2026-12-20',
    targetDiscoverHref: '/discover?business_type=VETERINARY_CLINIC',
    targetDiscoverLabel: 'Jadwalkan Konsultasi Sterilisasi di Klinik Hewan',
    recommendedBusinessType: 'VETERINARY_CLINIC',
    keywords: [
      'steril kucing terdekat',
      'biaya steril kucing anjing',
      'perawatan pasca steril',
      'klinik bedah hewan',
    ],
    sections: [
      {
        heading: 'Keuntungan Kesehatan Jangka Panjang Sterilisasi',
        paragraphs: [
          'Selain mengendalikan populasi hewan terlantar, sterilisasi secara medis menurunkan risiko infeksi rahim fatal (pyometra), tumor kelenjar susu pada betina, serta masalah prostat dan kebiasaan kabur/berkelahi pada jantan.',
        ],
      },
      {
        heading: 'Persiapan Sebelum Tindakan Operasi',
        paragraphs: [
          'Pastikan anabul dalam kondisi fit, sudah divaksin dasar, dan menjalani puasa makan/minum sesuai instruksi dokter hewan (umumnya 6–8 jam sebelum anestesi). Untuk anabul usia dewasa/senior, cek darah pra-anestesi sangat disarankan.',
        ],
      },
      {
        heading: 'Perawatan 7–10 Hari Setelah Pulang ke Rumah',
        paragraphs: [
          'Keberhasilan pemulihan pasca-bedah sangat ditentukan oleh kedisiplinan pemilik saat perawatan di rumah.',
        ],
        checklist: [
          'Pasang Elizabeth Collar (cone) sepanjang waktu agar anabul tidak menjilat atau menggigit jahitan.',
          'Batasi aktivitas melompat dan berlari selama minimal 7 hari pertama.',
          'Berikan obat antibiotik dan anti-nyeri tepat waktu sesuai resep digital dari dokter hewan.',
          'Segera hubungi klinik melalui chat cabang Pawsnora jika luka tampak bengkak berat, basah bernanah, atau anabul tidak mau makan >24 jam.',
        ],
      },
    ],
    faqs: [
      {
        question: 'Berapa usia ideal kucing atau anjing untuk disteril?',
        answer:
          'Umumnya mulai usia 5–6 bulan untuk kucing (berat minimal 2 kg) dan 6–12 bulan untuk anjing tergantung ras. Konsultasikan langsung dengan dokter hewan untuk waktu terbaik.',
      },
    ],
  },
];

export function findPetCareGuideBySlug(slug: string): PetCareGuide | undefined {
  return PET_CARE_GUIDES.find((guide) => guide.slug === slug);
}
