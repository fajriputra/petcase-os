/**
 * Akun contoh untuk lingkungan pengembangan lokal. Dibuat oleh `pnpm prisma:seed:demo`.
 * Hanya ditampilkan di UI saat NEXT_PUBLIC_APP_ENV === 'development'.
 */
export const DEV_DEMO_PASSWORD = 'PetCare#2026';

export interface DevDemoAccount {
  email: string;
  name: string;
  business: string;
  role: string;
  scope: string;
}

export const DEV_DEMO_ACCOUNTS: readonly DevDemoAccount[] = [
  // Klinik Hewan Nusantara (CLINIC_PRO · 3 Cabang)
  {
    email: 'pemilik@demo.petcare.test',
    name: 'Sari Wulandari',
    business: 'Klinik Hewan Nusantara (Pro)',
    role: 'Pemilik Bisnis',
    scope: 'Semua 3 cabang (Kemang, Bintaro, Bandung)',
  },
  {
    email: 'manajer.kemang@demo.petcare.test',
    name: 'Hendra Wijaya',
    business: 'Klinik Hewan Nusantara (Pro)',
    role: 'Manajer Cabang',
    scope: 'Kemang & Bintaro',
  },
  {
    email: 'drh.rina@demo.petcare.test',
    name: 'drh. Rina Pratama',
    business: 'Klinik Hewan Nusantara (Pro)',
    role: 'Dokter Hewan',
    scope: 'Cabang Kemang saja',
  },
  {
    email: 'apoteker.klinik@demo.petcare.test',
    name: 'apt. Farhan Hakim',
    business: 'Klinik Hewan Nusantara (Pro)',
    role: 'Apoteker / Farmasi',
    scope: 'Kemang & Bandung',
  },
  {
    email: 'kasir.bintaro@demo.petcare.test',
    name: 'Dewi Lestari',
    business: 'Klinik Hewan Nusantara (Pro)',
    role: 'Kasir / POS',
    scope: 'Cabang Bintaro saja',
  },
  // RS Hewan Sentosa Medika (HOSPITAL_ENTERPRISE · 3 Cabang)
  {
    email: 'direktur@rs-sentosa.test',
    name: 'drh. Agus Suryanto',
    business: 'RS Hewan Sentosa (Enterprise)',
    role: 'Pemilik Bisnis',
    scope: 'Semua 3 cabang (Jakarta, Surabaya, Bali)',
  },
  {
    email: 'drh.bedah@rs-sentosa.test',
    name: 'drh. Kevin Mahendra',
    business: 'RS Hewan Sentosa (Enterprise)',
    role: 'Dokter Hewan & Bedah',
    scope: 'Jakarta & Surabaya',
  },
  {
    email: 'perawat.icu@rs-sentosa.test',
    name: 'Siti Aisyah',
    business: 'RS Hewan Sentosa (Enterprise)',
    role: 'Perawat ICU',
    scope: 'Jakarta Pusat saja',
  },
  // Meow & Woof Petshop (PETSHOP_STARTER · 1 Cabang)
  {
    email: 'owner@meowwoof.test',
    name: 'Jessica Tan',
    business: 'Meow & Woof Petshop (Starter)',
    role: 'Pemilik Bisnis',
    scope: 'PIK Jakarta Utara (Starter)',
  },
  {
    email: 'groomer@meowwoof.test',
    name: 'Maya Putri',
    business: 'Meow & Woof Petshop (Starter)',
    role: 'Groomer & Pet Hotel',
    scope: 'PIK Jakarta Utara',
  },
  // Pawtopia Hotel & Spa (CLINIC_PRO · TRIALING 14 Hari · 2 Cabang)
  {
    email: 'owner@pawtopia.test',
    name: 'Fajar Nugroho',
    business: 'Pawtopia Hotel & Spa (Trial 14 Hari)',
    role: 'Pemilik Bisnis',
    scope: 'Sleman & Semarang',
  },
  // Pemilik Hewan (Portal Anabul)
  {
    email: 'nadia.pawrent@demo.petcare.test',
    name: 'Nadia Kusuma',
    business: 'Portal Anabul (Pemilik Hewan)',
    role: 'Pemilik Hewan',
    scope: 'Tertaut ke Mochi & Ciko',
  },
];
