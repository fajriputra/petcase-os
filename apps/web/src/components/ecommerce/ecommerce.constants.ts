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

export const SUPPORTED_COURIER_CHOICES: ReadonlyArray<{ value: CourierProvider; label: string }> = [
  { value: 'SELF_PICKUP', label: 'Ambil di Toko' },
  { value: 'BRANCH_DRIVER', label: 'Kurir Internal Cabang' },
  { value: 'GOSEND', label: 'GoSend' },
  { value: 'GRABEXPRESS', label: 'GrabExpress' },
  { value: 'JNE', label: 'JNE' },
  { value: 'JNT', label: 'J&T Express' },
  { value: 'SICEPAT', label: 'SiCepat' },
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
