/**
 * Urutan prioritas pintasan Bottom Navbar seluler Dashboard Bisnis.
 * Sistem otomatis memilih hingga 4 menu teratas yang benar-benar diizinkan oleh RBAC & Paket aktif,
 * lalu menaruh tombol "Menu" di slot ke-5 untuk membuka sidebar lengkap.
 */
export const WORKSPACE_MOBILE_PRIORITY_PATHS: readonly string[] = [
  'dashboard',
  'pos',
  'appointments',
  'clinical/encounters',
  'ecommerce',
  'chat',
  'patients',
  'pet-services',
  'queues',
  'inventory',
  'pharmacy',
  'finance',
  'hospital',
  'customers',
  'notifications',
  'reports',
];

export const WORKSPACE_MOBILE_SHORT_LABELS: Readonly<Record<string, string>> = {
  dashboard: 'Beranda',
  overview: 'Ringkasan',
  notifications: 'Notif',
  customers: 'Pelanggan',
  patients: 'Pasien',
  appointments: 'Jadwal',
  queues: 'Antrean',
  'clinical/encounters': 'Klinis',
  pharmacy: 'Farmasi',
  inventory: 'Stok',
  pos: 'Kasir',
  finance: 'Keuangan',
  'pet-services': 'Layanan',
  hospital: 'Rawat Inap',
  ecommerce: 'Toko',
  chat: 'Chat',
  reports: 'Laporan',
};
