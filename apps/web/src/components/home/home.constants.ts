import {
  Award,
  BarChart3,
  BedDouble,
  BellRing,
  Building2,
  CalendarCheck2,
  Clock,
  CreditCard,
  FileCheck2,
  FlaskConical,
  Globe2,
  HeartHandshake,
  Home,
  MapPin,
  MessageSquare,
  Package,
  QrCode,
  Scissors,
  ShieldCheck,
  ShoppingBag,
  Siren,
  Sparkles,
  Stethoscope,
  Store,
  Tag,
  TrendingUp,
  Truck,
  Users,
} from 'lucide-react';
import type {
  HomeAdvantageCard,
  HomeCategoryShortcut,
  HomeFaqItem,
  HomeModuleTab,
  HomeOutcomeCard,
  HomePainComparisonRow,
  HomePricingComparisonRow,
  HomePricingTier,
  HomeQuickFilter,
  HomeStepItem,
  HomeTrustCard,
} from './home.types';

export const HOME_HERO_TICKERS: readonly string[] = [
  'Kasir Gabungan Produk & Jasa',
  'WA Otomatis Nomor Cabang Sendiri',
  'Pantau Banyak Cabang dari HP',
  'Anti-Selisih Kasir & Stok Kedaluwarsa FEFO',
  'Booking Online 24/7, Toko Online & Chat',
];

export const HOME_BUSINESS_TRUST_POINTS: readonly string[] = [
  'Tanpa kartu kredit · Uji coba gratis 14 hari',
  'Cocok untuk 1 toko hingga jaringan RS Hewan multi-cabang',
  'Berjalan lancar di HP, tablet & komputer kasir',
];

export const HOME_PET_PARENT_TRUST_POINTS: readonly string[] = [
  'Gratis 100% selamanya untuk pemilik hewan',
  'Login cepat via Google, Passkey, atau Email OTP',
  'Booking 24/7, belanja QRIS & chat cabang realtime',
];

export const HOME_CATEGORY_SHORTCUTS: readonly HomeCategoryShortcut[] = [
  {
    id: 'clinic',
    label: 'Klinik & Dokter Hewan',
    subtitle: 'Konsultasi, vaksin & lab',
    href: '/discover?business_type=VETERINARY_CLINIC',
    icon: Stethoscope,
  },
  {
    id: 'emergency',
    label: 'IGD Darurat 24 Jam',
    subtitle: 'Siaga penanganan cepat',
    href: '/emergency',
    icon: Siren,
    urgent: true,
  },
  {
    id: 'petshop',
    label: 'Belanja Produk Petshop',
    subtitle: 'Pakan, obat & kurir',
    href: '/discover/products',
    icon: ShoppingBag,
  },
  {
    id: 'grooming',
    label: 'Grooming & Spa',
    subtitle: 'Mandi sehat & potong kuku',
    href: '/discover?q=grooming',
    icon: Scissors,
  },
  {
    id: 'boarding',
    label: 'Hotel & Boarding',
    subtitle: 'Penitipan foto harian',
    href: '/discover?q=boarding',
    icon: Home,
  },
  {
    id: 'hospital',
    label: 'Rumah Sakit Hewan',
    subtitle: 'Rawat inap, ICU & bedah',
    href: '/discover?business_type=ANIMAL_HOSPITAL',
    icon: Building2,
  },
];

export const HOME_PAIN_COMPARISONS: readonly HomePainComparisonRow[] = [
  {
    manual: 'Jadwal grooming & kamar pet hotel sering bentrok karena dicatat di chat atau buku.',
    modern: 'Slot meja, groomer, ruang periksa & kamar hotel terkunci otomatis anti-bentrok.',
  },
  {
    manual: 'Admin sibuk membalas chat tanya harga, stok, dan pengingat jadwal satu per satu.',
    modern: 'Booking 24/7, katalog toko online, dan pengingat WA otomatis dari nomor toko sendiri.',
  },
  {
    manual: 'Tutup kasir harus lembur mencocokkan nota kertas, tunai, transfer, dan QRIS.',
    modern: 'Rekonsiliasi sesi kasir shift real-time; uang tunai, QRIS, dan jurnal otomatis klop.',
  },
  {
    manual: 'Pakan & obat kedaluwarsa menumpuk di rak karena stok gudang tidak terlacak batch.',
    modern:
      'Buku besar stok anti-negatif dengan kontrol batch FEFO, opname buta & peringatan dini.',
  },
  {
    manual: 'Riwayat vaksin, alergi anabul, dan data pelanggan hilang saat staf berpindah kerja.',
    modern:
      'Rekam medis SOAP terkunci permanen, buku vaksin digital & CRM tersimpan aman per cabang.',
  },
];

export const HOME_OUTCOME_CARDS: readonly HomeOutcomeCard[] = [
  {
    title: 'Pulang Tepat Waktu, Uang Kasir Cocok',
    description:
      'Setiap transaksi POS, DP hotel, dan belanja online langsung terhitung per shift kasir dan masuk laporan otomatis.',
    icon: Clock,
  },
  {
    title: 'Jadwal Penuh & Pelanggan Balik Lagi',
    description:
      'Booking publik 24/7, poin loyalitas, voucher cabang, dan sapaan WA otomatis membuat pelanggan rutin kembali.',
    icon: TrendingUp,
  },
  {
    title: 'Modal Aman dari Barang Kedaluwarsa',
    description:
      'Lacak batch masuk-keluar FEFO, valuasi FIFO/WAC, serta rekomendasi restok otomatis sebelum stok habis.',
    icon: Package,
  },
  {
    title: 'Tenang Keluar Kota, Cabang Tetap Jalan',
    description:
      'Pantau omzet, antrean dokter, okupansi hotel, dan audit log staf seluruh cabang secara real-time dari HP.',
    icon: ShieldCheck,
  },
];

export const HOME_MODULE_TABS: readonly HomeModuleTab[] = [
  {
    id: 'grooming',
    label: 'Salon Grooming',
    headline: 'Antrean grooming tertata, bebas bentrok meja & groomer',
    summary:
      'Atur paket mandi sehat, potong bulu, catatan alergi anabul, checklist pra-grooming, hingga foto hasil sebelum & sesudah yang langsung masuk tagihan kasir.',
    bullets: [
      'Slot anti-bentrok berdasarkan meja grooming & jadwal groomer',
      'Catatan karakter, alergi kulit, & gaya potong tersimpan per anabul',
      'Pengingat WA otomatis H-1 & 2 jam sebelum jadwal kunjungan',
      'Kirim progres live & tagihan otomatis langsung ke layar kasir POS',
    ],
    previewTitle: 'Antrean Grooming · Cabang Kemang',
    previewBadge: 'Kapasitas 85%',
    previewMetrics: [
      { label: 'Jadwal Hari Ini', value: '14 Anabul' },
      { label: 'Sedang Mandi', value: '3 Meja Aktif' },
      { label: 'Siap Dijemput', value: '5 Selesai' },
    ],
    previewRows: [
      {
        title: 'Milo · Pomeranian',
        detail: 'Full Spa + Potong Kuku · 10:00 WIB',
        status: 'Siap Jemput',
      },
      {
        title: 'Mochi · British Shorthair',
        detail: 'Mandi Jamur + Blower · 11:30 WIB',
        status: 'Dikerjakan',
      },
      {
        title: 'Boba · Golden Retriever',
        detail: 'Grooming Medis · 13:00 WIB',
        status: 'Terjadwal',
      },
    ],
    icon: Scissors,
  },
  {
    id: 'pos',
    label: 'Kasir, Stok & Toko Online',
    headline: 'Kasir POS cepat + etalase toko online cabang dalam satu stok',
    summary:
      'Satu stok gudang melayani kasir toko fisik (bahkan saat internet offline) sekaligus pesanan online pelanggan dengan QRIS & pilihan kurir.',
    bullets: [
      'Kasir gabungan produk ritel & jasa (Tunai, QRIS statis/dinamis, Transfer, EDC)',
      'Mode POS tangguh offline — antrean transaksi otomatis sinkron saat online',
      'Toko online cabang mendukung Pickup, Kurir Cabang, GoSend, Grab, JNE & J&T',
      'Kontrol batch FEFO, blind stock opname, PO pemasok & transfer antar cabang',
      'Pengaturan Perangkat Cabang: Printer Thermal 58/80mm + Laci Kasir, Label Barcode ZPL/TSPL & Barcode Scanner',
    ],
    previewTitle: 'Kasir Shift Pagi · POS & Toko Online',
    previewBadge: 'Stok Sinkron',
    previewMetrics: [
      { label: 'Omzet Shift', value: 'Rp 6.420.000' },
      { label: 'Order Online', value: '8 Dikemas' },
      { label: 'Stok Kritis', value: '2 SKU FEFO' },
    ],
    previewRows: [
      {
        title: 'ORD-2612-8841 · GoSend Instant',
        detail: 'Royal Canin Hair & Skin 2kg · QRIS Lunas',
        status: 'Siap Pickup',
      },
      {
        title: 'INV-KMG-0412 · Kasir Fisik',
        detail: 'Grooming + Vitamin Bulu · Member Gold',
        status: 'Lunas',
      },
      {
        title: 'PO-2612-0019 · PT Pakan Nusantara',
        detail: 'Restok 40 sak · Valuasi FIFO',
        status: 'Diterima',
      },
    ],
    icon: Store,
  },
  {
    id: 'hotel',
    label: 'Pet Hotel & Boarding',
    headline: 'Papan okupansi kamar live, anti-dobel booking & update foto harian',
    summary:
      'Pisahkan kamar boarding sehat dari bangsal rawat inap klinis. Kelola aturan DP, jadwal makan/vitamin, dan kirim foto harian ke portal pemilik.',
    bullets: [
      'Papan okupansi kamar live per tipe suite (VIP Cat, Dog Kennel, Deluxe)',
      'Kunci tanggal otomatis anti-dobel booking + aturan DP & batas batal',
      'Log harian pakan, nafsu makan, obat/vitamin, dan foto kondisi anabul',
      'Notifikasi pengingat check-in H-1 & update langsung ke Portal Anabul',
    ],
    previewTitle: 'Papan Kamar Pet Hotel · Live',
    previewBadge: '12 / 15 Terisi',
    previewMetrics: [
      { label: 'Check-In Hari Ini', value: '4 Kamar' },
      { label: 'Check-Out Hari Ini', value: '2 Kamar' },
      { label: 'Update Foto Harian', value: '100% Terkirim' },
    ],
    previewRows: [
      {
        title: 'VIP Cat Suite 02 · Luna',
        detail: 'Makan siang habis · Mood ceria · Foto terkirim',
        status: 'Aktif',
      },
      {
        title: 'Deluxe Kennel 05 · Bruno',
        detail: 'Jalan sore 16:00 WIB · Vitamin diberikan',
        status: 'Aktif',
      },
      {
        title: 'Standard Cat 07 · Oyen',
        detail: 'Check-out besok 14:00 WIB · DP Lunas',
        status: 'Check-Out H-1',
      },
    ],
    icon: BedDouble,
  },
  {
    id: 'clinic',
    label: 'Klinik & RS Hewan',
    headline: 'Rekam medis SOAP terkunci, farmasi FEFO, lab, ICU & bedah',
    summary:
      'Dirancang untuk praktik dokter hewan hingga RS hewan penuh: triase IGD, rekam medis immutable, racikan obat, order laboratorium, lampiran radiologi, bank darah & bedah.',
    bullets: [
      'Rekam medis SOAP terstruktur & terkunci pasca-finalisasi dengan amandemen kronologis',
      'Resep digital terhubung farmasi FEFO, obat racikan (compounding) & obat terkendali',
      'Order laboratorium, verifikasi hasil, lampiran radiologi & rawat inap ICU/Bedah',
      'Integrasi Timbangan Digital (WebSerial), Lab Analyzer (HL7) & Radiologi USG/X-Ray (DICOM)',
      'Pengingat booster vaksin otomatis + buku kesehatan digital bagi pemilik anabul',
    ],
    previewTitle: 'Klinik & Rawat Inap · Ruang Periksa 1',
    previewBadge: 'IGD Siaga 24 Jam',
    previewMetrics: [
      { label: 'Antrean Dokter', value: '6 Pasien' },
      { label: 'Lab Terverifikasi', value: '9 Panel' },
      { label: 'Rawat Inap / ICU', value: '4 Bangsal' },
    ],
    previewRows: [
      {
        title: 'Coco · Anjing Mix (Triase Kuning)',
        detail: 'SOAP + Panel Hematologi + Resep FEFO',
        status: 'Diperiksa',
      },
      {
        title: 'Neko · Kucing Persia',
        detail: 'Vaksin F3 Booster · Kartu Vaksin Terbit',
        status: 'Finalisasi',
      },
      {
        title: 'Max · Husky (ICU Bed 02)',
        detail: 'SpO2 98% · Infus RL 20 ml/jam · Stabil',
        status: 'Terpantau',
      },
    ],
    icon: Stethoscope,
  },
  {
    id: 'chat',
    label: 'Chat & WhatsApp',
    headline: 'Chat cabang realtime + WA otomatis dari nomor toko sendiri',
    summary:
      'Hubungkan pemilik anabul dan tim cabang dalam satu ekosistem: chat dua arah, tele-triage dokter hewan, pengingat WA otomatis, artikel edukasi cabang, serta akun resmi mitra di komunitas.',
    bullets: [
      'Chat dua arah realtime antara Portal Anabul & dasbor staf cabang',
      'Jalur khusus Tele-Triage dokter hewan untuk konsultasi awal gejala',
      'WA Gateway per cabang dengan proteksi quiet hours (21.00–08.00 WIB)',
      'Sapaan & pengingat otomatis pelanggan tidak berkunjung >30 hari / jatuh tempo vaksin',
      'Publikasi Artikel Edukasi Cabang di /guides & Akun Resmi Mitra di /community',
    ],
    previewTitle: 'Kotak Masuk Cabang & WA Gateway',
    previewBadge: 'WA Terhubung',
    previewMetrics: [
      { label: 'Chat Aktif', value: '7 Percakapan' },
      { label: 'WA Terkirim Hari Ini', value: '42 Pesan' },
      { label: 'Respons Rata-Rata', value: '2 Menit' },
    ],
    previewRows: [
      {
        title: 'Ibu Sinta · Milo (Grooming)',
        detail: '"Milo sudah wangi & siap dijemput ya Kak!"',
        status: 'Dibaca',
      },
      {
        title: 'Bapak Reza · Tele-Triage',
        detail: 'Konsultasi awal nafsu makan turun -> Jadwal 15:00',
        status: 'Dokter Aktif',
      },
      {
        title: 'Kampanye Re-Engagement >30 Hari',
        detail: '18 pelanggan rutin menerima pengingat grooming',
        status: 'Terkirim',
      },
    ],
    icon: MessageSquare,
  },
  {
    id: 'loyalty',
    label: 'Loyalitas, BI & Akuntansi',
    headline: 'Program member QR, analitik lintas cabang & buku besar akuntansi',
    summary:
      'Ubah pengunjung sekali datang menjadi pelanggan setia sekaligus kelola pembukuan double-entry, neraca, laba rugi, dan ekspor e-Faktur DJP.',
    bullets: [
      'Poin loyalitas, level member, promo & voucher khusus per cabang',
      'Laporan BI lintas cabang (omzet, margin, valuasi stok FIFO/WAC) ekspor Excel',
      'Buku besar akuntansi penuh (COA, Jurnal Double-Entry, Neraca, Laba Rugi, e-Faktur)',
      'Asisten AI terkendali untuk draf SOAP/ringkasan & peramalan restok otomatis',
    ],
    previewTitle: 'Ringkasan Eksekutif Multi-Cabang',
    previewBadge: 'Bulan Berjalan',
    previewMetrics: [
      { label: 'Pendapatan Total', value: 'Rp 148,5 jt' },
      { label: 'Margin Bersih', value: '34,2%' },
      { label: 'Pelanggan Repeat', value: '68%' },
    ],
    previewRows: [
      {
        title: 'Cabang Kemang Utama',
        detail: 'Klinik + Grooming + Toko Online · 312 transaksi',
        status: '+18% MoM',
      },
      {
        title: 'Cabang Bintaro Jaya',
        detail: 'Petshop + Pet Hotel · 204 transaksi',
        status: '+12% MoM',
      },
      {
        title: 'Jurnal Otomatis & e-Faktur',
        detail: '100% faktur terposting seimbang ke Buku Besar',
        status: 'Siap Ekspor',
      },
    ],
    icon: BarChart3,
  },
];

export const HOME_ADVANTAGE_CARDS: readonly HomeAdvantageCard[] = [
  {
    badge: 'WhatsApp',
    title: 'WA Otomatis Nomor Cabang Sendiri',
    description:
      'Kirim pengingat booking, vaksin, tagihan, dan progres anabul langsung dari nomor cabang dengan aturan jam tenang anti-spam.',
    icon: MessageSquare,
  },
  {
    badge: 'Realtime',
    title: 'Chat Cabang & Tele-Triage Dokter',
    description:
      'Percakapan dua arah antara pemilik hewan dan resepsionis atau dokter hewan langsung di dalam ekosistem Pawsnora.',
    icon: HeartHandshake,
  },
  {
    badge: 'E-Commerce',
    title: 'Toko Online + Pickup & Kurir Cabang',
    description:
      'Etalase produk real-time tersambung stok gudang, mendukung Ambil di Toko, Kurir Cabang, GoSend, GrabExpress, JNE, J&T & SiCepat.',
    icon: Truck,
  },
  {
    badge: 'Reservasi',
    title: 'Booking Online 24/7 & Konversi 1-Klik',
    description:
      'Terima permintaan jadwal kapan saja, lalu ubah menjadi agenda kalender operasional dan pasien terdaftar dalam satu klik.',
    icon: CalendarCheck2,
  },
  {
    badge: 'Klinis',
    title: 'Buku Vaksin, Health Passport & Perangkat Medis',
    description:
      'Rekam medis & buku vaksin digital untuk pemilik hewan, terhubung ke Timbangan Digital, Lab Analyzer (HL7) & Radiologi USG/X-Ray (DICOM).',
    icon: FileCheck2,
  },
  {
    badge: 'Loyalitas',
    title: 'Poin Member, Voucher & Promo Cabang',
    description:
      'Tingkatkan kunjungan berulang dengan sistem poin otomatis, kode promo fleksibel, dan riwayat penukaran transparan.',
    icon: Award,
  },
  {
    badge: 'Pembayaran',
    title: 'QRIS, Payment Gateway & Perangkat Kasir',
    description:
      'Terima pembayaran lokal QRIS & Virtual Account lengkap dengan dukungan Printer Thermal 58/80mm, Laci Kasir, Label Barcode ZPL/TSPL & Barcode Scanner.',
    icon: QrCode,
  },
  {
    badge: 'Retensi',
    title: 'Re-Engagement Pelanggan Otomatis',
    description:
      'Deteksi pelanggan yang >30 hari belum grooming atau jatuh tempo booster vaksin, lalu sapa otomatis via WhatsApp.',
    icon: Sparkles,
  },
  {
    badge: 'Direktori',
    title: 'Peta Lokasi, IGD 24 Jam, Panduan & Komunitas',
    description:
      'Cabang tampil di direktori publik & IGD 24 Jam, dapat menerbitkan Artikel Edukasi di /guides serta hadir sebagai Akun Resmi Mitra di /community.',
    icon: MapPin,
  },
  {
    badge: 'Akuntansi',
    title: 'Laporan BI, Buku Besar & e-Faktur',
    description:
      'Pantau omzet, margin, valuasi stok FIFO/WAC, neraca, laba rugi double-entry, dan ekspor CSV Excel serta e-Faktur DJP.',
    icon: BarChart3,
  },
  {
    badge: 'Inventaris',
    title: 'Buku Besar Stok, Racikan & Forecasting',
    description:
      'Stok anti-negatif, kontrol batch FEFO, obat racikan farmasi, blind stock opname, EDI pemasok & peramalan restok otomatis.',
    icon: FlaskConical,
  },
  {
    badge: 'Notifikasi',
    title: 'Pusat Notifikasi Omnichannel & Audit',
    description:
      'Notifikasi in-app, email OTP, WhatsApp, serta kontrol akses 9 peran per cabang, MFA/Passkey, dan jejak audit permanen.',
    icon: BellRing,
  },
];

export const HOME_QUICK_FILTERS: readonly HomeQuickFilter[] = [
  { id: 'all', label: 'Semua Mitra' },
  { id: 'emergency', label: 'IGD 24 Jam' },
  { id: 'ecommerce', label: 'Toko Online & Kurir' },
  { id: 'clinic', label: 'Klinik Hewan' },
  { id: 'petshop', label: 'Petshop' },
];

export const HOME_TRUST_CARDS: readonly HomeTrustCard[] = [
  {
    badge: 'Komunikasi Aman',
    title: 'WA Nomor Bisnis Sendiri + Jam Tenang',
    description:
      'Kredensial WA terenkripsi per tenant dengan jam tenang otomatis 21.00–08.00 WIB agar komunikasi ke pelanggan tetap sopan dan aman.',
    icon: MessageSquare,
  },
  {
    badge: 'Anti-Bentrok',
    title: 'Kunci Slot Jadwal, Kamar & Stok Reservasi',
    description:
      'Perlindungan otomatis mencegah jadwal tumpang tindih, dobel booking kamar hotel, maupun stok minus saat transaksi bersamaan.',
    icon: CalendarCheck2,
  },
  {
    badge: 'Keamanan & UU PDP',
    title: 'Isolasi Data Bisnis, MFA/Passkey & Privasi',
    description:
      'Setiap bisnis terisolasi ketat, dilengkapi 9 peran staf per cabang, verifikasi dua langkah (MFA), Passkey & hak hapus akun UU PDP.',
    icon: ShieldCheck,
  },
  {
    badge: 'Lokal Indonesia',
    title: 'Dukungan Wilayah Indonesia, WIB/WITA/WIT & IGD',
    description:
      'Mendukung filter provinsi hingga kelurahan, tiga zona waktu Indonesia, mata uang Rupiah presisi tinggi, QRIS & pencari IGD 24 Jam.',
    icon: Globe2,
  },
];

export const HOME_ONBOARDING_STEPS: readonly HomeStepItem[] = [
  {
    step: '01',
    title: 'Daftar 2 Menit Tanpa Kartu Kredit',
    description:
      'Pilih akun Pemilik Bisnis atau Pemilik Hewan, masuk via Google/Email/Passkey, dan ruang kerja cabang langsung terbentuk otomatis.',
    icon: Users,
  },
  {
    step: '02',
    title: 'Atur Layanan, Produk & Tim Cabang',
    description:
      'Masukkan katalog grooming, kamar pet hotel, produk ritel, jam operasional 7 hari, dan undang kasir, groomer, atau dokter hewan.',
    icon: Tag,
  },
  {
    step: '03',
    title: 'Buka Kasir & Terima Booking Online',
    description:
      'Aktifkan etalase direktori publik untuk mulai menerima booking 24/7, pesanan toko online QRIS, dan chat langsung dari pemilik anabul.',
    icon: CreditCard,
  },
];

export const HOME_PRICING_TIERS: readonly HomePricingTier[] = [
  {
    id: 'PETSHOP_STARTER',
    name: 'Petshop & Grooming Starter',
    subtitle: 'Untuk Petshop Mandiri, Salon Grooming & Pet Hotel Cabang Tunggal',
    monthlyPrice: 299000,
    annualTotal: 2990000,
    annualMonthlyEquivalent: 249167,
    annualSavings: 598000,
    branchLimit: '1 Cabang Operasional',
    staffLimit: 'Hingga 5 Anggota Tim',
    features: [
      'Kasir POS ritel/jasa lengkap dengan shift kasir, mode siaga offline & printer thermal/label',
      'Salon grooming anti-bentrok, Pet Hotel (kamar live & foto harian) & buku besar stok FEFO',
      'Booking online 24/7, toko online + kurir, QRIS cabang & chat pelanggan realtime',
      'WhatsApp nomor bisnis sendiri, poin loyalitas member, voucher promo & akun resmi komunitas',
    ],
    ctaLabel: 'Coba Gratis 14 Hari — Starter',
  },
  {
    id: 'CLINIC_PRO',
    name: 'Klinik Hewan Pro',
    subtitle: 'Untuk Praktik & Klinik Dokter Hewan Hingga 3 Cabang',
    popular: true,
    monthlyPrice: 799000,
    annualTotal: 7990000,
    annualMonthlyEquivalent: 665833,
    annualSavings: 1598000,
    branchLimit: 'Hingga 3 Cabang',
    staffLimit: 'Hingga 25 Anggota Tim',
    features: [
      'Seluruh fitur Starter + Rekam Medis SOAP terkunci, Buku Vaksin & Order Laboratorium',
      'Farmasi FEFO, obat racikan, kontrol kedaluwarsa & buku besar narkotika',
      'Pengadaan pemasok (PO, GRN, retur), transfer antar-cabang & webhook API',
      'Integrasi Timbangan Digital & Lab Analyzer (HL7), laporan BI serta valuasi stok FIFO/WAC',
    ],
    ctaLabel: 'Coba Gratis 14 Hari — Klinik Pro',
  },
  {
    id: 'HOSPITAL_ENTERPRISE',
    name: 'Rumah Sakit & Jaringan',
    subtitle: 'Untuk RS Hewan 24 Jam & Grup Multi-Cabang Hingga 25 Cabang',
    monthlyPrice: 1999000,
    annualTotal: 19990000,
    annualMonthlyEquivalent: 1665833,
    annualSavings: 3998000,
    branchLimit: 'Hingga 25 Cabang',
    staffLimit: 'Hingga 200 Anggota Tim',
    features: [
      'Seluruh fitur Klinik Pro + Rawat Inap Bangsal/ICU, IGD 24 Jam & Bedah 8-Langkah',
      'Bank darah, monitor ICU lanjutan, lampiran radiologi & peralatan medis',
      'Akuntansi Buku Besar Double-Entry, Neraca, Laba Rugi & e-Faktur DJP',
      'Asisten AI terkendali, Demand Forecasting & EDI Pemasok multi-cabang',
    ],
    ctaLabel: 'Coba Gratis 14 Hari — RS & Jaringan',
  },
];

export const HOME_PRICING_COMPARISON: readonly HomePricingComparisonRow[] = [
  {
    feature: 'Batas Cabang Operasional',
    starter: '1 Cabang',
    professional: '3 Cabang',
    enterprise: '25 Cabang',
  },
  {
    feature: 'Batas Anggota Tim & Dokter',
    starter: '5 Orang',
    professional: '25 Orang',
    enterprise: '200 Orang',
  },
  {
    feature: 'Kasir POS, Shift Kasir & Mode Offline',
    starter: true,
    professional: true,
    enterprise: true,
    requiredModules: ['module.pos'],
  },
  {
    feature: 'Salon Grooming & Jadwal Anti-Bentrok',
    starter: true,
    professional: true,
    enterprise: true,
    requiredModules: ['module.grooming'],
  },
  {
    feature: 'Pet Hotel (Kamar Live & Foto Harian)',
    starter: true,
    professional: true,
    enterprise: true,
    requiredModules: ['module.boarding'],
  },
  {
    feature: 'Buku Besar Stok FEFO & Opname Buta',
    starter: true,
    professional: true,
    enterprise: true,
    requiredModules: ['module.inventory'],
  },
  {
    feature: 'Direktori Publik, Booking 24/7 & Toko Online Kurir',
    starter: true,
    professional: true,
    enterprise: true,
    requiredModules: ['module.pos'],
  },
  {
    feature: 'WhatsApp Nomor Toko Sendiri, Poin Loyalitas & Promo Voucher',
    starter: true,
    professional: true,
    enterprise: true,
    requiredModules: ['module.whatsapp', 'module.loyalty'],
  },
  {
    feature: 'Rekam Medis SOAP, Vaksinasi, Persetujuan & Order Laboratorium',
    starter: false,
    professional: true,
    enterprise: true,
    requiredModules: ['module.clinical'],
  },
  {
    feature: 'Farmasi FEFO, Obat Racikan & Log Obat Terkendali',
    starter: false,
    professional: true,
    enterprise: true,
    requiredModules: ['module.pharmacy'],
  },
  {
    feature: 'Pengadaan Pemasok (PO, GRN, Retur) & Webhook Integrasi',
    starter: false,
    professional: true,
    enterprise: true,
    requiredModules: ['module.procurement', 'module.webhooks'],
  },
  {
    feature: 'Rawat Inap Bangsal/ICU, Triase IGD & Bedah 8-Langkah',
    starter: false,
    professional: false,
    enterprise: true,
    requiredModules: ['module.hospital', 'module.surgery'],
  },
  {
    feature: 'Bank Darah, Monitor ICU, Radiologi, Akuntansi GL, e-Faktur & Asisten AI',
    starter: false,
    professional: false,
    enterprise: true,
    requiredModules: ['module.hospital'],
  },
  {
    feature:
      'Integrasi Perangkat Cabang (Printer Thermal/Label, Timbangan, Lab HL7 & Radiologi DICOM)',
    starter: 'Thermal, Barcode & Label',
    professional: '+ Timbangan & Lab HL7',
    enterprise: 'Lengkap + DICOM & ICU',
  },
  {
    feature: 'Publikasi Artikel Edukasi & Akun Resmi Komunitas Cabang',
    starter: true,
    professional: true,
    enterprise: true,
  },
];

export const HOME_FAQ_ITEMS: readonly HomeFaqItem[] = [
  {
    id: 'trial',
    question: 'Apakah benar bisa uji coba gratis tanpa kartu kredit?',
    answer:
      'Ya. Saat mendaftar sebagai Pemilik Bisnis, Anda langsung mendapatkan masa uji coba gratis selama 14 hari dengan akses modul penuh tanpa perlu memasukkan kartu kredit.',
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
      'Kami mendukung QRIS Dinamis (semua bank & e-wallet), Virtual Account 7 bank (BCA, Mandiri, BNI, BRI, CIMB Niaga, Bank Sahabat Sampoerna, Sinarmas), serta Gerai Retail (Alfamart, Alfamidi, Pos Indonesia, Pegadaian, Dan+Dan). Upgrade paket di tengah periode berjalan mendapat kredit prorata otomatis tanpa denda.',
  },
  {
    id: 'security',
    question: 'Bagaimana keamanan data antar-bisnis dan kepatuhan UU PDP?',
    answer:
      'Pawsnora menerapkan isolasi data yang ketat antar organisasi bisnis, pengaturan hak akses 9 peran staf per cabang, verifikasi dua langkah (MFA) & Passkey, rekam medis terkunci pasca-finalisasi, serta fitur penghapusan akun mandiri sesuai UU PDP.',
  },
];

export const HOME_PET_PARENT_BENEFITS: readonly string[] = [
  'Booking grooming, pet hotel & kunjungan dokter hewan 24/7 tanpa antre telepon',
  'Belanja pakan & kebutuhan anabul lintas cabang dengan QRIS & pilihan kurir cepat',
  'Buku Vaksin Digital (Health Passport), progres grooming live, foto harian pet hotel & riwayat nota cabang terpadu',
  'Sinkronisasi Kalender Privat (.ics & Google Calendar) untuk pengingat booster vaksin & jadwal kunjungan otomatis',
  'Pencari Klinik Darurat IGD 24 Jam + Chat cabang & Tele-Triage dokter hewan',
  'Komunitas Anabul — berbagi momen foto/video, tanya dokter hewan, info hewan hilang & adopsi',
  'Panduan & Artikel Komunitas — baca, simpan favorit & tulis pengalaman merawat anabul di /guides',
];

export const HOME_DEFAULT_COOLPAY_BADGES: readonly string[] = [
  'QRIS Dinamis',
  'Virtual Account (BCA, Mandiri, BNI, BRI, CIMB Niaga, Sampoerna, Sinarmas)',
  'Alfamart & Alfamidi',
  'Pos Indonesia, Pegadaian & Dan+Dan',
];
