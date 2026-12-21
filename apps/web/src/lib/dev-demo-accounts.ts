/**
 * Akun contoh untuk lingkungan pengembangan lokal. Dibuat oleh `pnpm prisma:seed:demo`.
 * Hanya ditampilkan di UI saat NEXT_PUBLIC_APP_ENV === 'development'.
 */
export const DEV_DEMO_PASSWORD = 'PetCare#2026';

export interface DevDemoAccount {
  email: string;
  name: string;
  role: string;
  scope: string;
}

export const DEV_DEMO_ACCOUNTS: readonly DevDemoAccount[] = [
  {
    email: 'pemilik@demo.petcare.test',
    name: 'Sari Wulandari',
    role: 'Pemilik bisnis',
    scope: 'Semua cabang, semua izin',
  },
  {
    email: 'drh.rina@demo.petcare.test',
    name: 'drh. Rina Pratama',
    role: 'Dokter hewan',
    scope: 'Cabang Utama saja',
  },
  {
    email: 'resepsionis@demo.petcare.test',
    name: 'Budi Santoso',
    role: 'Resepsionis',
    scope: 'Cabang Utama & Bintaro',
  },
];
