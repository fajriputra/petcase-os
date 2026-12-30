import type { BranchGalleryCategory, CourierProvider } from '@/components/public/public.types';
import type { SelectOption } from '@/components/ui/select.types';

export const ECOMMERCE_WORKSPACE_TABS = [
  {
    id: 'orders',
    label: 'Pesanan & Kurir',
    permission: ['ecommerce.read', 'ecommerce.manage'] as const,
  },
  {
    id: 'bookings',
    label: 'Booking Online Masuk',
    permission: ['ecommerce.read', 'ecommerce.manage'] as const,
  },
  {
    id: 'reviews',
    label: 'Ulasan Pelanggan',
    permission: ['ecommerce.read', 'ecommerce.manage'] as const,
  },
  {
    id: 'profile',
    label: 'Pengaturan Direktori & Toko',
    permission: 'ecommerce.manage',
  },
] as const;

export type EcommerceWorkspaceTabId = (typeof ECOMMERCE_WORKSPACE_TABS)[number]['id'];

export const ECOMMERCE_SECTION_META = {
  profile: {
    title: 'Profil Toko & Galeri',
    description:
      'Atur visibilitas direktori publik, layanan booking 24/7, kurir pengiriman, dan galeri foto cabang.',
    permission: ['ecommerce.read', 'ecommerce.manage'] as const,
  },
  'promo-kit': {
    title: 'Kit Promosi & QR',
    description:
      'Cetak poster QR A5/A4 untuk meja kasir dan pasang widget lencana terverifikasi di website cabang.',
    permission: ['ecommerce.read', 'ecommerce.manage'] as const,
  },
  bookings: {
    title: 'Booking Online Masuk',
    description:
      'Kelola permintaan reservasi online 24/7 dari pemilik hewan dan konfirmasi jadwal cabang.',
    permission: ['ecommerce.read', 'ecommerce.manage'] as const,
  },
  orders: {
    title: 'Pesanan & Kurir',
    description:
      'Pantau pesanan etalase toko online, verifikasi pembayaran, dan atur pengiriman kurir.',
    permission: ['ecommerce.read', 'ecommerce.manage'] as const,
  },
  reviews: {
    title: 'Ulasan Pelanggan',
    description:
      'Tanggapi ulasan pemilik hewan dan sinkronkan ulasan Google Reviews cabang Anda.',
    permission: ['ecommerce.read', 'ecommerce.manage'] as const,
  },
} as const;

export type EcommerceSectionId = keyof typeof ECOMMERCE_SECTION_META;

export const LEGACY_COURIER_ALIAS_MAP: Readonly<Record<string, string>> = {
  GOSEND: 'GOJEK',
  GRABEXPRESS: 'GRAB',
};

export function normalizeClientCouriers(list: ReadonlyArray<string>): CourierProvider[] {
  const seen = new Set<string>();
  const normalized: CourierProvider[] = [];
  for (const raw of list) {
    const clean = raw.trim().toUpperCase();
    if (!clean) continue;
    const canonical = LEGACY_COURIER_ALIAS_MAP[clean] ?? clean;
    if (!seen.has(canonical)) {
      seen.add(canonical);
      normalized.push(canonical);
    }
  }
  return normalized;
}

export const SUPPORTED_COURIER_CHOICES: ReadonlyArray<{ value: CourierProvider; label: string }> = [
  { value: 'SELF_PICKUP', label: 'Ambil di Toko' },
  { value: 'BRANCH_DRIVER', label: 'Kurir Internal Cabang' },
  { value: 'GOJEK', label: 'Gojek' },
  { value: 'GRAB', label: 'Grab' },
  { value: 'SICEPAT', label: 'SiCepat' },
  { value: 'JNE', label: 'JNE' },
  { value: 'JNT', label: 'J&T Express' },
];

export const BRANCH_GALLERY_CATEGORY_OPTIONS: readonly SelectOption<BranchGalleryCategory>[] = [
  { value: 'EXTERIOR', label: 'Tampak Depan & Papan Nama' },
  { value: 'INTERIOR', label: 'Area Tunggu & Resepsionis' },
  { value: 'GROOMING', label: 'Ruang Grooming & Spa' },
  { value: 'CLINIC', label: 'Ruang Periksa & Klinik' },
  { value: 'HOTEL', label: 'Kamar Pet Hotel / Boarding' },
  { value: 'PRODUCTS', label: 'Rak Produk Petshop' },
  { value: 'TEAM', label: 'Tim Dokter & Staf' },
];

export const STORE_PROFILE_INITIAL = {
  is_listed: true,
  headline: '',
  description: '',
  accepts_online_booking: true,
  accepts_ecommerce: true,
  require_booking_deposit: false,
  booking_deposit_type: 'FIXED' as 'FIXED' | 'PERCENTAGE',
  booking_deposit_value: '50000',
  delivery_radius_km: '15',
  base_shipping_fee: '15000',
  video_url: '',
  instagram_handle: '',
  tiktok_handle: '',
  website_url: '',
  is_featured: false,
  featured_tagline: '',
  featured_until: '',
};

export const LOCAL_COURIER_CHECKBOX_ITEMS: ReadonlyArray<{
  value: CourierProvider;
  label: string;
  desc: string;
}> = [
  {
    value: 'SELF_PICKUP',
    label: 'Ambil di Toko',
    desc: 'Pelanggan ambil di kasir',
  },
  {
    value: 'BRANCH_DRIVER',
    label: 'Kurir Internal Cabang',
    desc: 'Kurir internal milik cabang',
  },
];
