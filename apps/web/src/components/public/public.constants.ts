import { BookOpen, Compass, HeartHandshake, ShoppingBag, Siren } from 'lucide-react';
import type { SelectOption } from '@/components/ui/select.types';
import type {
  CourierProvider,
  DeliveryMethod,
  PublicBookingStatus,
  PublicNavItem,
  StorefrontOrderStatus,
  StorefrontPaymentMethod,
} from './public.types';

export const PUBLIC_HEADER_NAV_ITEMS: readonly PublicNavItem[] = [
  { href: '/discover', label: 'Direktori', icon: Compass },
  { href: '/discover/products', label: 'Belanja', icon: ShoppingBag },
  { href: '/emergency', label: 'IGD 24 Jam', icon: Siren, urgent: true },
  { href: '/guides', label: 'Panduan', icon: BookOpen },
  { href: '/#pricing', label: 'Paket' },
  { href: '/#faq', label: 'FAQ' },
];

export const PUBLIC_NAV_ITEMS: readonly PublicNavItem[] = [
  { href: '/discover', label: 'Cari Petshop', icon: Compass },
  { href: '/discover/products', label: 'Belanja Produk', icon: ShoppingBag },
  { href: '/emergency', label: 'Darurat 24 Jam', icon: Siren, urgent: true },
  { href: '/portal', label: 'Portal Anabul', icon: HeartHandshake },
];

export const PUBLIC_BUSINESS_FILTER_OPTIONS: readonly SelectOption[] = [
  { value: '', label: 'Semua tipe bisnis' },
  { value: 'VETERINARY_CLINIC', label: 'Klinik Hewan' },
  { value: 'ANIMAL_HOSPITAL', label: 'Rumah Sakit Hewan' },
  { value: 'VETERINARY_PRACTICE', label: 'Praktik Dokter Hewan' },
  { value: 'PETSHOP', label: 'Petshop & Grooming' },
  { value: 'MIXED', label: 'Grup Multi-Layanan' },
];

export const PUBLIC_RADIUS_OPTIONS: readonly SelectOption[] = [
  { value: '', label: 'Semua jarak' },
  { value: '5', label: 'Dalam 5 km' },
  { value: '10', label: 'Dalam 10 km' },
  { value: '25', label: 'Dalam 25 km' },
  { value: '50', label: 'Dalam 50 km' },
];

export const DELIVERY_METHOD_OPTIONS: readonly SelectOption<DeliveryMethod>[] = [
  { value: 'PICKUP', label: 'Ambil sendiri di toko (Gratis)' },
  { value: 'BRANCH_COURIER', label: 'Kurir internal cabang' },
  { value: 'THIRD_PARTY_COURIER', label: 'Kurir pihak ketiga (GoSend / Grab / JNE / J&T)' },
];

export const COURIER_OPTIONS_BY_METHOD: Readonly<
  Record<DeliveryMethod, readonly SelectOption<CourierProvider>[]>
> = {
  PICKUP: [{ value: 'SELF_PICKUP', label: 'Ambil sendiri di cabang' }],
  BRANCH_COURIER: [{ value: 'BRANCH_DRIVER', label: 'Kurir resmi cabang' }],
  THIRD_PARTY_COURIER: [
    { value: 'GOSEND', label: 'GoSend Instant / Same Day (+Rp18.000)' },
    { value: 'GRABEXPRESS', label: 'GrabExpress Instant (+Rp18.000)' },
    { value: 'JNE', label: 'JNE Reguler (+Rp12.000)' },
    { value: 'JNT', label: 'J&T Express (+Rp12.000)' },
    { value: 'SICEPAT', label: 'SiCepat Reguler (+Rp12.000)' },
  ],
};

export const COURIER_LABELS: Readonly<Record<CourierProvider, string>> = {
  SELF_PICKUP: 'Ambil di Toko',
  BRANCH_DRIVER: 'Kurir Cabang',
  GOSEND: 'GoSend',
  GRABEXPRESS: 'GrabExpress',
  JNE: 'JNE',
  JNT: 'J&T Express',
  SICEPAT: 'SiCepat',
};

export const STOREFRONT_ORDER_STATUS_LABELS: Readonly<Record<StorefrontOrderStatus, string>> = {
  PENDING_PAYMENT: 'Menunggu Pembayaran',
  PAID: 'Dibayar',
  PACKING: 'Sedang Dikemas',
  READY_FOR_PICKUP: 'Siap Diambil',
  SHIPPED: 'Dalam Pengiriman',
  COMPLETED: 'Selesai',
  CANCELLED: 'Dibatalkan',
};

export const STOREFRONT_ORDER_STATUS_OPTIONS: readonly SelectOption<StorefrontOrderStatus>[] = [
  { value: 'PAID', label: 'Dibayar' },
  { value: 'PACKING', label: 'Sedang Dikemas' },
  { value: 'READY_FOR_PICKUP', label: 'Siap Diambil di Toko' },
  { value: 'SHIPPED', label: 'Dikirim via Kurir' },
  { value: 'COMPLETED', label: 'Selesai Diterima' },
  { value: 'CANCELLED', label: 'Batalkan Pesanan' },
];

export const PUBLIC_BOOKING_STATUS_LABELS: Readonly<Record<PublicBookingStatus, string>> = {
  PENDING: 'Menunggu Konfirmasi',
  CONFIRMED: 'Dikonfirmasi',
  REJECTED: 'Ditolak',
  CONVERTED: 'Masuk Jadwal',
};

export const STOREFRONT_TABS = [
  { id: 'shop', label: 'Belanja Toko Online' },
  { id: 'booking', label: 'Booking Online 24/7' },
  { id: 'reviews', label: 'Ulasan Pelanggan' },
] as const;

export type StorefrontTabId = (typeof STOREFRONT_TABS)[number]['id'];

export const DAY_NAMES_ID: readonly string[] = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];

export const RATING_OPTIONS: readonly SelectOption[] = [
  { value: '5', label: '5 Bintang — Sangat memuaskan' },
  { value: '4', label: '4 Bintang — Baik' },
  { value: '3', label: '3 Bintang — Cukup' },
  { value: '2', label: '2 Bintang — Kurang' },
  { value: '1', label: '1 Bintang — Sangat kurang' },
];

export const PUBLIC_BOOKING_INITIAL = {
  service_name: '',
  customer_name: '',
  customer_phone: '',
  customer_email: '',
  pet_name: '',
  species_label: 'Kucing',
  requested_start_at: '',
  notes: '',
};

export const STOREFRONT_PAYMENT_METHOD_OPTIONS: readonly SelectOption<StorefrontPaymentMethod>[] = [
  { value: 'QRIS_DYNAMIC', label: 'QRIS Dinamis (Otomatis Terverifikasi)' },
  { value: 'QRIS_STATIC', label: 'QRIS Statis Cabang' },
  { value: 'PAY_ON_DELIVERY', label: 'Bayar di Lokasi / Saat Terima' },
];

export const PUBLIC_CHECKOUT_INITIAL = {
  customer_name: '',
  customer_phone: '',
  customer_email: '',
  delivery_method: 'PICKUP' as DeliveryMethod,
  courier_provider: 'SELF_PICKUP' as CourierProvider,
  payment_method: 'QRIS_DYNAMIC' as StorefrontPaymentMethod,
  shipping_address: '',
  notes: '',
};

export const PUBLIC_REVIEW_INITIAL = {
  customer_name: '',
  rating: '5',
  comment: '',
};
