import {
  buildParagraphRichBlock,
  DEFAULT_ANNOUNCEMENT_BANNER,
  DEFAULT_HOME_LANDING_SECTIONS,
  DEFAULT_LEGAL_DOCUMENTS,
  DEFAULT_PAWRENT_APP_CONTENT,
  DEFAULT_PLAN_PRESENTATIONS,
} from './seed-cms-extended-defaults.ts';

/**
 * Data bawaan awal CMS Pemilik SaaS (artikel panduan, profil situs, FAQ, Pusat Bantuan, Tentang,
 * presentasi paket, kanal CoolPay, dokumen legal UU PDP, landing page B2B, dan konten Pawrents/Mobile).
 * Disemai idempoten via `ON CONFLICT DO NOTHING` sehingga perubahan konten oleh Pemilik SaaS
 * di Konsol /platform tidak pernah tertimpa.
 */

export interface SeedCmsArticle {
  readonly slug: string;
  readonly title: string;
  readonly summary: string;
  readonly category: string;
  readonly readingMinutes: number;
  readonly targetDiscoverHref: string;
  readonly targetDiscoverLabel: string;
  readonly recommendedBusinessType: string;
  readonly keywords: readonly string[];
  readonly sections: readonly {
    readonly heading: string;
    readonly paragraphs: readonly string[];
    readonly checklist?: readonly string[];
  }[];
  readonly faqs: readonly { readonly question: string; readonly answer: string }[];
  readonly authorName: string;
  readonly authorRole: string;
}

export const DEFAULT_CMS_ARTICLES: readonly SeedCmsArticle[] = [
  {
    slug: 'jadwal-vaksinasi-kucing-dan-anjing-indonesia',
    title: 'Jadwal Vaksinasi Lengkap Kucing & Anjing di Indonesia (Update Terbaru)',
    summary:
      'Panduan lengkap usia ideal vaksin F3/F4/Rabies untuk kucing serta DHPPiL/Rabies untuk anjing, persiapan sebelum ke klinik hewan, dan cara memantau booster digital.',
    category: 'Vaksinasi',
    readingMinutes: 6,
    targetDiscoverHref: '/discover?business_type=VETERINARY_CLINIC',
    targetDiscoverLabel: 'Cari Klinik Hewan untuk Vaksinasi',
    recommendedBusinessType: 'VETERINARY_CLINIC',
    keywords: [
      'jadwal vaksin kucing',
      'jadwal vaksin anjing',
      'vaksin f3 f4 rabies',
      'klinik hewan vaksinasi terdekat',
    ],
    authorName: 'Tim Medis Veteriner Pawsnora',
    authorRole: 'Redaksi Kesehatan Hewan',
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
    targetDiscoverHref: '/emergency',
    targetDiscoverLabel: 'Buka Pencari IGD Hewan 24 Jam',
    recommendedBusinessType: 'ANIMAL_HOSPITAL',
    keywords: [
      'igd hewan 24 jam terdekat',
      'klinik hewan darurat',
      'kucing susah pipis darurat',
      'anjing kejang pertolongan pertama',
    ],
    authorName: 'Tim Medis Veteriner Pawsnora',
    authorRole: 'Redaksi Kegawatdaruratan',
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
    ],
  },
  {
    slug: 'tips-memilih-salon-grooming-hewan-aman-higienis',
    title: 'Cara Memilih Salon Grooming Kucing & Anjing yang Aman, Bersih & Minim Stres',
    summary:
      'Checklist standar kebersihan alat, penanganan kulit sensitif/jamur, hingga pentingnya sistem booking slot anti-tumpuk agar anabul tetap nyaman saat grooming.',
    category: 'Grooming',
    readingMinutes: 5,
    targetDiscoverHref: '/discover?q=grooming',
    targetDiscoverLabel: 'Cari Salon Grooming Terdekat',
    recommendedBusinessType: 'PETSHOP',
    keywords: ['grooming kucing terdekat', 'grooming anjing aman', 'mandi jamur kucing'],
    authorName: 'Tim Redaksi Pawsnora',
    authorRole: 'Panduan Perawatan Harian',
    sections: [
      {
        heading: '5 Standar Salon Grooming Berkualitas',
        paragraphs: [
          'Grooming bukan sekadar membuat bulu wangi, melainkan pemeriksaan berkala kebersihan telinga, kuku, kutu, dan kesehatan kulit anabul.',
        ],
        checklist: [
          'Sterilisasi sisir, gunting, clipper, dan handuk untuk setiap hewan guna mencegah penularan jamur & kutu.',
          'Pemisahan area tunggu atau jadwal antara kucing dan anjing untuk menekan tingkat stres.',
          'Tersedia pilihan sampo hipoalergenik, anti-jamur, dan anti-kutu yang jelas formulanya.',
          'Pemeriksaan pra-grooming (suhu, kondisi kulit, luka, bulu kusut) dicatat sebelum mandi dimulai.',
          'Sistem booking jadwal terstruktur sehingga anabul tidak menunggu terlalu lama.',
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
    targetDiscoverHref: '/discover?q=hotel',
    targetDiscoverLabel: 'Cari Pet Hotel & Boarding Terdekat',
    recommendedBusinessType: 'PETSHOP',
    keywords: ['pet hotel terdekat', 'penitipan kucing aman', 'boarding anjing harian'],
    authorName: 'Tim Redaksi Pawsnora',
    authorRole: 'Panduan Pet Hotel',
    sections: [
      {
        heading: 'Hal Wajib Dicek Sebelum Booking Kamar Pet Hotel',
        paragraphs: [
          'Lonjakan reservasi saat libur panjang membuat banyak pet hotel penuh jauh hari. Pastikan Anda mengecek foto ruang kamar asli dan ulasan terverifikasi pelanggan sebelum membayar DP.',
        ],
        checklist: [
          'Kamar boarding hewan sehat terpisah total dari ruang isolasi atau rawat inap klinis.',
          'Syarat wajib bebas kutu/jamur dan status vaksinasi aktif demi melindungi semua penghuni hotel.',
          'Ventilasi ruangan baik, suhu stabil, dan jadwal pembersihan minimal 2 kali sehari.',
          'Tersedia laporan update foto/video harian serta catatan makan, minum, dan buang air.',
        ],
      },
    ],
    faqs: [
      {
        question: 'Berapa hari sebelumnya sebaiknya booking pet hotel untuk musim liburan?',
        answer:
          'Disarankan 2–4 minggu sebelum tanggal keberangkatan, terutama untuk tipe VIP Cat Suite atau kamar anjing ras besar.',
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
    targetDiscoverHref: '/discover/products',
    targetDiscoverLabel: 'Belanja Pakan Asli dari Petshop Mitra',
    recommendedBusinessType: 'PETSHOP',
    keywords: ['pakan kucing terbaik', 'pakan anjing sesuai usia', 'transisi pakan kucing'],
    authorName: 'Tim Redaksi Pawsnora',
    authorRole: 'Panduan Nutrisi Hewan',
    sections: [
      {
        heading: 'Sesuaikan Formula Pakan dengan Tahap Kehidupan (Life Stage)',
        paragraphs: [
          'Kebutuhan protein, kalsium, taurin, dan kalori berubah signifikan sejak masa pertumbuhan hingga usia senior.',
        ],
        checklist: [
          'Kitten & Puppy (<1 tahun): Kalori tinggi, DHA untuk perkembangan otak, dan ukuran kibble kecil.',
          'Adult (1–7 tahun): Nutrisi seimbang; pilih formula indoor/steril bila anabul kurang aktif.',
          'Senior (>7 tahun): Protein mudah cerna, dukungan sendi, dan kadar fosfor terkontrol.',
        ],
      },
    ],
    faqs: [
      {
        question: 'Lebih baik pakan kering (dry food) atau pakan basah (wet food)?',
        answer:
          'Kombinasi keduanya (mixed feeding) sangat baik terutama untuk kucing agar asupan cairan hariannya tercukupi.',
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
    targetDiscoverHref: '/discover?business_type=VETERINARY_CLINIC',
    targetDiscoverLabel: 'Jadwalkan Konsultasi Sterilisasi di Klinik Hewan',
    recommendedBusinessType: 'VETERINARY_CLINIC',
    keywords: ['steril kucing terdekat', 'biaya steril kucing anjing', 'perawatan pasca steril'],
    authorName: 'Tim Medis Veteriner Pawsnora',
    authorRole: 'Redaksi Klinis & Bedah',
    sections: [
      {
        heading: 'Keuntungan Kesehatan Jangka Panjang Sterilisasi',
        paragraphs: [
          'Selain mengendalikan populasi hewan terlantar, sterilisasi secara medis menurunkan risiko infeksi rahim fatal (pyometra), tumor kelenjar susu pada betina, serta masalah prostat pada jantan.',
        ],
      },
      {
        heading: 'Persiapan Sebelum Tindakan Operasi',
        paragraphs: [
          'Pastikan anabul dalam kondisi fit, sudah divaksin dasar, dan menjalani puasa sesuai instruksi dokter hewan (umumnya 6–8 jam sebelum anestesi).',
        ],
      },
    ],
    faqs: [
      {
        question: 'Berapa lama masa pemulihan setelah sterilisasi?',
        answer:
          'Umumnya 7–10 hari dengan penggunaan E-collar agar anabul tidak menjilati jahitan serta kontrol luka sesuai jadwal dokter hewan.',
      },
    ],
  },
];

export const DEFAULT_PLATFORM_SITE_SETTINGS: Record<string, unknown> = {
  site_profile: {
    brand_name: 'Pawsnora',
    tagline: 'Direktori Klinik Hewan, Petshop & Platform Operasional Pet Care',
    description:
      'Temukan klinik hewan, IGD 24 jam, petshop, salon grooming & pet hotel terdekat dengan ulasan terverifikasi dan booking 24/7. Sekaligus platform operasional modern untuk bisnis pet care Indonesia.',
    support_email: 'hellopawsnora@gmail.com',
    support_whatsapp: '+62 812-0000-0000',
    support_hours: 'Senin–Sabtu, 08.00–20.00 WIB',
    whatsapp_sla_label: 'Estimasi balas ±15 menit pada jam kerja',
    footer_summary:
      'Ekosistem digital untuk pemilik hewan dan pelaku usaha pet care di Indonesia—mendukung zona waktu WIB/WITA/WIT, pembayaran lokal QRIS, serta perlindungan data pribadi sesuai UU PDP.',
    country_served: 'Indonesia',
  },
  about_content: {
    eyebrow: 'Tentang Pawsnora',
    headline: 'Infrastruktur Digital Terpadu untuk Ekosistem Perawatan Hewan Indonesia',
    lead: 'Pawsnora dibangun untuk menjembatani dua sisi utama industri pet care di Indonesia: pelaku usaha (petshop, salon grooming, pet hotel, praktik dokter hewan, klinik hewan, hingga rumah sakit hewan multi-cabang) dan jutaan pemilik hewan yang membutuhkan akses layanan terpercaya secara cepat.',
    lead_rich: buildParagraphRichBlock(
      'Pawsnora dibangun untuk menjembatani dua sisi utama industri pet care di Indonesia: pelaku usaha (petshop, salon grooming, pet hotel, praktik dokter hewan, klinik hewan, hingga rumah sakit hewan multi-cabang) dan jutaan pemilik hewan yang membutuhkan akses layanan terpercaya secara cepat.',
    ),
    b2b_title: 'Untuk Mitra Bisnis (B2B)',
    b2b_description:
      'Arsitektur modular multi-tenant dengan isolasi data hingga lapisan database, buku besar inventaris anti-negatif, rekam medis SOAP terkunci, serta akuntansi buku besar double-entry.',
    b2b_description_rich: buildParagraphRichBlock(
      'Arsitektur modular multi-tenant dengan isolasi data hingga lapisan database, buku besar inventaris anti-negatif, rekam medis SOAP terkunci, serta akuntansi buku besar double-entry.',
    ),
    b2c_title: 'Untuk Pemilik Hewan (B2C)',
    b2c_description:
      'Direktori berbasis lokasi GPS, pencari klinik darurat IGD 24 jam, belanja toko online cabang dengan kurir, buku vaksin digital, foto harian pet hotel, Komunitas Anabul, panduan terkurasi, dan chat cabang gratis selamanya.',
    b2c_description_rich: buildParagraphRichBlock(
      'Direktori berbasis lokasi GPS, pencari klinik darurat IGD 24 jam, belanja toko online cabang dengan kurir, buku vaksin digital, foto harian pet hotel, Komunitas Anabul, panduan terkurasi, dan chat cabang gratis selamanya.',
    ),
  },
  help_guides: {
    headline: 'Kami Siap Membantu Tim Bisnis & Pemilik Anabul',
    business_guides: [
      {
        title: 'Menyiapkan Cabang & Jam Operasional 7 Hari',
        detail:
          'Buka Pengaturan → Cabang untuk mengisi alamat wilayah lengkap, kode pos, koordinat GPS, jadwal buka 7 hari, status IGD 24 Jam, dan tampilkan cabang ke direktori publik.',
      },
      {
        title: 'Menghubungkan WA Gateway & Pembayaran QRIS Cabang',
        detail:
          'Masuk ke Pengaturan → Integrasi untuk mendaftarkan nomor WhatsApp cabang, mengatur metode pembayaran QRIS cabang, serta menguji kirim pesan otomatis.',
      },
      {
        title: 'Mengelola Langganan, Prorata & Upgrade Paket',
        detail:
          'Buka Pengaturan → Langganan untuk melihat utilisasi cabang & staf, melakukan upgrade paket dengan kredit prorata otomatis, serta mengunduh Kuitansi PDF.',
      },
      {
        title: 'Menyiapkan Perangkat Cabang & Local Device Bridge',
        detail:
          'Masuk ke Pengaturan → Perangkat & Alat Cabang untuk mendaftarkan printer thermal kasir, printer label barcode, timbangan digital, hingga integrasi alat lab & radiologi serta uji alurnya di tab Pratinjau Alur Live (POV).',
      },
      {
        title: 'Menulis Artikel Edukasi & Akun Resmi Komunitas',
        detail:
          'Buka menu Artikel & Edukasi untuk menyusun panduan perawatan bergambar atas nama klinik/cabang di /guides, atau aktifkan posting atas nama Akun Resmi Mitra di /community sesuai peran staf.',
      },
    ],
    pawrent_guides: [
      {
        title: 'Cara Booking Layanan atau Belanja Produk Online',
        detail:
          'Buka menu Cari Petshop atau Belanja Produk, pilih cabang terdekat, tambahkan produk ke keranjang atau pilih kartu layanan & slot jadwal booking 24/7, lalu simpan kode konfirmasi Anda.',
      },
      {
        title: 'Menautkan Data Klinik ke Portal Anabul',
        detail:
          'Masuk ke akun Pemilik Hewan di Portal Pelanggan lalu masukkan nomor telepon yang terdaftar di klinik untuk menampilkan buku vaksin & riwayat kunjungan secara otomatis.',
      },
      {
        title: 'Berbagi Momen di Komunitas Anabul & Menulis Panduan',
        detail:
          'Buka Komunitas Anabul (/community) untuk berbagi foto & video pendek, bertanya ke dokter hewan, atau melapor hewan hilang/adopsi. Anda juga bisa menyimpan bookmark & menulis panduan perawatan dari menu Artikel Saya.',
      },
      {
        title: 'Hak Privasi & Penghapusan Akun Mandiri (UU PDP)',
        detail:
          'Anda dapat mengajukan penghapusan akun & data pribadi kapan saja melalui halaman Penghapusan Akun Mandiri (/account-deletion) dengan masa tenggang pembatalan 14 hari.',
      },
    ],
  },
  home_faqs: [
    {
      id: 'trial',
      question: 'Apakah benar bisa uji coba gratis tanpa kartu kredit?',
      answer:
        'Ya. Saat mendaftar sebagai Pemilik Bisnis, Anda langsung mendapatkan masa uji coba gratis selama 14 hari dengan akses modul penuh paket pilihan tanpa perlu memasukkan kartu kredit.',
    },
    {
      id: 'pawrent-free',
      question: 'Apakah Portal Pemilik Hewan (Pet Parent) gratis digunakan?',
      answer:
        'Gratis 100% selamanya. Pemilik anabul dapat mencari klinik atau petshop terdekat, mencari IGD 24 jam, memesan jadwal grooming/klinik, berbelanja produk, melihat buku vaksin digital, dan chat cabang tanpa biaya langganan.',
    },
    {
      id: 'easy-ui',
      question: 'Apakah antarmukanya mudah dipakai oleh kasir dan groomer?',
      answer:
        'Seluruh menu Pawsnora berbahasa Indonesia yang jelas, responsif untuk HP/tablet/komputer, serta hanya menampilkan menu sesuai peran masing-masing staf agar operasional harian tidak membingungkan.',
    },
    {
      id: 'chat-triage',
      question: 'Bagaimana cara kerja Chat Cabang & Tele-Triage dokter hewan?',
      answer:
        'Pemilik hewan dapat memulai percakapan langsung dari etalase cabang atau Portal Anabul. Tim resepsionis dan dokter hewan cabang membalas dari satu kotak masuk terpadu lengkap dengan tombol rekomendasi jadwal kunjungan.',
    },
    {
      id: 'wa-gateway',
      question: 'Apakah notifikasi WhatsApp bisa memakai nomor toko sendiri dengan aman?',
      answer:
        'Bisa. Setiap cabang dapat menghubungkan kanal WhatsApp miliknya sendiri. Sistem juga menerapkan jam tenang (21.00–08.00 WIB) dan pembatasan laju pengiriman agar nomor cabang tetap aman.',
    },
    {
      id: 'guest-checkout',
      question: 'Apakah pelanggan harus membuat akun untuk belanja atau booking online?',
      answer:
        'Tidak wajib untuk tamu—pelanggan dapat langsung berbelanja atau mengajukan booking lalu melacak status melalui kode pesanan/booking di Portal. Namun jika masuk sebagai akun Pemilik Hewan, riwayat vaksin, foto hotel harian, dan chat cabang tersimpan otomatis.',
    },
    {
      id: 'billing',
      question: 'Metode pembayaran apa saja yang didukung untuk langganan paket bisnis?',
      answer:
        'Kami mendukung QRIS Dinamis, Virtual Account 7 bank (BCA, Mandiri, BNI, BRI, CIMB Niaga, Bank Sahabat Sampoerna, Sinarmas), serta Gerai Ritel (Alfamart, Alfamidi, Pos Indonesia, Pegadaian, Dan+Dan) melalui CoolPay. Upgrade paket di tengah periode berjalan mendapat kredit prorata otomatis tanpa denda.',
    },
    {
      id: 'security',
      question: 'Bagaimana keamanan data antar-bisnis dan kepatuhan UU PDP?',
      answer:
        'Pawsnora menerapkan isolasi data yang ketat antar organisasi bisnis, pengaturan hak akses 9 peran staf per cabang, verifikasi dua langkah (MFA) & Passkey, rekam medis terkunci pasca-finalisasi, serta fitur penghapusan akun mandiri sesuai UU PDP.',
    },
  ],
  coolpay_payment_methods: {
    enabled_codes: [
      'QRIS',
      'VA_BCA',
      'VA_MANDIRI',
      'VA_BNI',
      'VA_BRI',
      'VA_CIMB',
      'VA_BSS',
      'VA_SINARMAS',
      'RETAIL_ALFAMART',
      'RETAIL_ALFAMIDI',
      'RETAIL_POS_INDONESIA',
      'RETAIL_PEGADAIAN',
      'RETAIL_DANDAN',
    ],
  },
  announcement_banner: DEFAULT_ANNOUNCEMENT_BANNER,
  legal_documents: DEFAULT_LEGAL_DOCUMENTS,
  plan_presentations: DEFAULT_PLAN_PRESENTATIONS,
  pawrent_app_content: DEFAULT_PAWRENT_APP_CONTENT,
  home_landing_sections: DEFAULT_HOME_LANDING_SECTIONS,
};
