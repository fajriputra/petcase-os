export type AuthShellVariant = 'login' | 'business' | 'pet_parent';

export interface AuthShellCardItem {
  readonly badge: string;
  readonly title: string;
  readonly body: string;
}

export interface AuthShellConfig {
  readonly eyebrow: string;
  readonly headline: string;
  readonly description: string;
  readonly cards: readonly AuthShellCardItem[];
  readonly footer: string;
}

export const AUTH_SHELL_CONFIGS: Readonly<Record<AuthShellVariant, AuthShellConfig>> = {
  login: {
    eyebrow: 'Akses Satu Pintu · Pawsnora',
    headline: 'Satu akun untuk merawat anabul atau menggerakkan operasional cabang.',
    description:
      'Sistem mengenali peran Anda secara otomatis—pemilik hewan langsung diarahkan ke Portal Anabul, sedangkan pemilik bisnis & staf ke ruang kerja cabang.',
    cards: [
      {
        badge: 'Pemilik Hewan',
        title: 'Portal Anabul & Riwayat Vaksin',
        body: 'Lacak pesanan toko online, progres grooming live, buku vaksin digital, dan chat cabang.',
      },
      {
        badge: 'Mitra Bisnis & Staf',
        title: 'Ruang Kerja Multi-Cabang Terisolasi',
        body: 'Kasir POS, antrean dokter hewan, rekam medis SOAP terkunci, farmasi FEFO, hingga buku besar.',
      },
      {
        badge: 'Keamanan Modern',
        title: 'Google, Passkey, OTP & Verifikasi 2 Langkah',
        body: 'Dilindungi isolasi data per cabang, hak akses peran ketat, dan kepatuhan UU PDP.',
      },
    ],
    footer: 'Ekosistem perawatan hewan Indonesia · Aman & terverifikasi.',
  },
  business: {
    eyebrow: 'Pendaftaran Mitra Bisnis · Uji Coba 14 Hari',
    headline:
      'Bangun operasional petshop, grooming, hotel & klinik yang tertib sejak hari pertama.',
    description:
      'Dukung 1 cabang hingga jaringan rumah sakit hewan dalam satu arsitektur rapi dengan isolasi data dan kontrol peran per cabang.',
    cards: [
      {
        badge: 'Operasional Harian',
        title: 'POS Offline-Ready, Grooming & Pet Hotel',
        body: 'Slot jadwal anti-bentrok, papan kamar live, kasir shift, dan etalase toko online + kurir.',
      },
      {
        badge: 'Klinis & Farmasi',
        title: 'Rekam Medis Terkunci, Lab & Stok FEFO',
        body: 'Catatan medis terkunci pasca-finalisasi, racikan obat, dan kontrol batch kedaluwarsa.',
      },
      {
        badge: 'Keuangan & Analitik',
        title: 'Laporan BI, Buku Besar & e-Faktur',
        body: 'Pantau margin lintas cabang, valuasi FIFO/WAC, neraca saldo, dan ekspor CSV DJP.',
      },
    ],
    footer: 'Tanpa kartu kredit · Ruang kerja langsung aktif setelah mendaftar.',
  },
  pet_parent: {
    eyebrow: 'Akun Pemilik Hewan · Gratis 100% Selamanya',
    headline: 'Semua catatan vaksin, jadwal grooming, dan kebutuhan anabul di satu tempat.',
    description:
      'Terhubung langsung dengan klinik hewan, salon grooming, pet hotel, dan petshop terdekat di sekitar lokasi Anda.',
    cards: [
      {
        badge: 'Kesehatan Anabul',
        title: 'Buku Vaksin Digital (Health Passport)',
        body: 'Simpan riwayat vaksinasi, berat badan, alergi, dan ringkasan kunjungan dokter hewan.',
      },
      {
        badge: 'Transparan & Cepat',
        title: 'Booking 24/7, Foto Hotel & Kurir',
        body: 'Pesan slot grooming/hotel kapan saja, pantau foto harian, dan belanja pakan via QRIS.',
      },
      {
        badge: 'Siaga 24 Jam',
        title: 'Pencari IGD Darurat & Tele-Triage',
        body: 'Temukan klinik siaga 24 jam terdekat dan chat langsung dengan cabang maupun dokter.',
      },
    ],
    footer: 'Gratis selamanya bagi pemilik hewan · Privasi terlindungi UU PDP.',
  },
};
