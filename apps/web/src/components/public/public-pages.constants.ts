import {
  BellRing,
  BookOpen,
  CalendarCheck2,
  Camera,
  FileCheck2,
  HeartHandshake,
  MessageSquare,
  MessagesSquare,
  QrCode,
  ShoppingBag,
  Siren,
} from 'lucide-react';
import type { HomeAdvantageCard, HomeStepItem } from '@/components/home/home.types';

export const APP_PAWRENT_FEATURES: readonly HomeAdvantageCard[] = [
  {
    badge: 'Booking 24/7',
    title: 'Cari & Pesan Layanan Terdekat',
    description:
      'Temukan salon grooming, pet hotel, dan klinik hewan di sekitar lokasi GPS Anda lalu pesan slot kunjungan tanpa antre telepon.',
    icon: CalendarCheck2,
  },
  {
    badge: 'E-Commerce',
    title: 'Belanja Produk Cabang & QRIS',
    description:
      'Beli pakan, vitamin, dan perlengkapan langsung dari stok resmi petshop cabang dengan Ambil di Toko maupun kurir instan & ekspedisi.',
    icon: ShoppingBag,
  },
  {
    badge: 'IGD 24 Jam',
    title: 'Pencari Klinik Darurat Siaga',
    description:
      'Prioritaskan klinik dan rumah sakit hewan berstatus IGD Siaga 24 Jam lengkap dengan tombol panggilan langsung dan rute peta.',
    icon: Siren,
  },
  {
    badge: 'Chat Realtime',
    title: 'Chat Cabang & Tele-Triage Dokter',
    description:
      'Tanya ketersediaan slot, konsultasi awal gejala anabul bersama dokter hewan, dan terima pengingat langsung di Portal Anabul.',
    icon: MessageSquare,
  },
  {
    badge: 'Pet Hotel',
    title: 'Progres Grooming & Foto Harian',
    description:
      'Pantau status pengerjaan grooming secara berkala serta laporan pakan, mood, dan foto harian anabul saat menginap di pet hotel.',
    icon: Camera,
  },
  {
    badge: 'Health Passport',
    title: 'Buku Vaksin & Riwayat Medis Digital',
    description:
      'Akses kartu vaksinasi resmi, grafik berat badan, alergi, dan ringkasan kunjungan klinik anabul kapan saja dibutuhkan.',
    icon: FileCheck2,
  },
  {
    badge: 'Loyalitas',
    title: 'Poin Member, Promo & Riwayat Nota Cabang',
    description:
      'Kumpulkan poin setiap transaksi, tukarkan voucher cabang, dan pantau gabungan riwayat booking, pesanan online, serta transaksi langsung di kasir cabang.',
    icon: QrCode,
  },
  {
    badge: 'Kalender',
    title: 'Kalender Anabul, Pengingat Vaksin & Ulasan',
    description:
      'Sinkronkan jadwal vaksin & kunjungan ke Kalender Privat (.ics) atau Google Calendar otomatis, serta bantu pemilik lain lewat ulasan terverifikasi.',
    icon: BellRing,
  },
  {
    badge: 'Komunitas',
    title: 'Komunitas Khusus Pecinta Hewan',
    description:
      'Berbagi momen foto & video pendek, tanya jawab ber-lencana Dokter Hewan, polling, serta info hewan hilang & adopsi.',
    icon: MessagesSquare,
  },
  {
    badge: 'Panduan',
    title: 'Panduan Kesehatan & Tulis Artikel',
    description:
      'Baca panduan dokter terkurasi, simpan bookmark favorit, serta tulis pengalaman merawat anabul Anda sendiri.',
    icon: BookOpen,
  },
];

export const APP_PAWRENT_STEPS: readonly HomeStepItem[] = [
  {
    step: '01',
    title: 'Daftar Gratis dalam 1 Menit',
    description:
      'Pilih akun Pemilik Hewan, masuk cepat dengan Google, Passkey, atau Email OTP, lalu tautkan nomor telepon Anda.',
    icon: HeartHandshake,
  },
  {
    step: '02',
    title: 'Pilih Klinik, Petshop atau Produk',
    description:
      'Gunakan direktori lokasi, peta interaktif, dan katalog belanja global untuk memilih layanan atau produk terbaik.',
    icon: ShoppingBag,
  },
  {
    step: '03',
    title: 'Pantau Semua dari Portal Anabul',
    description:
      'Lihat buku vaksin digital, foto harian pet hotel, chat cabang, dan lacak resi kurir secara transparan.',
    icon: QrCode,
  },
];

export const HELP_BUSINESS_GUIDES: readonly { readonly title: string; readonly detail: string }[] =
  [
    {
      title: 'Menyiapkan Cabang & Jam Operasional 7 Hari',
      detail:
        'Buka Pengaturan → Cabang untuk mengisi alamat lengkap, koordinat GPS, jadwal buka 7 hari, status IGD 24 Jam, dan tampilkan cabang ke direktori publik.',
    },
    {
      title: 'Menghubungkan WA Gateway & Payment Gateway (QRIS)',
      detail:
        'Masuk ke Pengaturan → Integrasi untuk mendaftarkan nomor WhatsApp cabang, kredensial payment gateway (CoolPay), serta menguji kirim pesan.',
    },
    {
      title: 'Mengelola Langganan & Upgrade Paket',
      detail:
        'Buka Pengaturan → Langganan untuk melihat utilisasi cabang & staf, melakukan checkout paket via QRIS/VA, atau berganti siklus bulanan/tahunan.',
    },
    {
      title: 'Menyiapkan Perangkat Cabang & Local Device Bridge',
      detail:
        'Buka Pengaturan → Perangkat Cabang untuk mengatur Printer Thermal 58/80mm, laci kasir, label barcode ZPL/TSPL, barcode scanner, timbangan digital, hingga menghubungkan Local Device Bridge untuk Lab Analyzer (HL7) dan Radiologi USG/X-Ray (DICOM).',
    },
    {
      title: 'Menulis Artikel Edukasi & Akun Resmi Komunitas',
      detail:
        'Terbitkan artikel edukasi ber-lencana cabang ke halaman Panduan (/guides) melalui menu Artikel Cabang, dan gunakan identitas resmi cabang saat berbagi informasi atau menjawab pertanyaan di Komunitas Anabul (/community).',
    },
  ];

export const HELP_PAWRENT_GUIDES: readonly { readonly title: string; readonly detail: string }[] = [
  {
    title: 'Cara Booking Layanan atau Belanja Produk Online',
    detail:
      'Buka menu Cari Petshop atau Belanja Produk, pilih cabang terdekat, tambahkan produk ke keranjang atau isi formulir booking, lalu simpan kode konfirmasi Anda.',
  },
  {
    title: 'Menautkan Data Klinik ke Portal Anabul',
    detail:
      'Masuk ke akun Pemilik Hewan di Portal Pelanggan lalu masukkan nomor telepon yang terdaftar di klinik untuk menampilkan buku vaksin & riwayat kunjungan secara otomatis.',
  },
  {
    title: 'Berbagi Momen di Komunitas Anabul & Menulis Panduan',
    detail:
      'Buka halaman Komunitas (/community) untuk mengunggah momen foto/video pendek, bertanya ke dokter hewan, atau membagikan info hewan hilang & adopsi. Anda juga dapat menulis pengalaman merawat anabul melalui tab Artikel di Portal Anabul (/portal?tab=articles).',
  },
  {
    title: 'Hak Privasi & Penghapusan Akun Mandiri (UU PDP)',
    detail:
      'Anda dapat mengajukan penghapusan akun & data pribadi kapan saja melalui halaman Penghapusan Akun Mandiri (/account-deletion) dengan masa tenggang pembatalan 14 hari.',
  },
];
