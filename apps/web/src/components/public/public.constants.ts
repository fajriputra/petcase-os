import { BookOpen, Compass, HeartHandshake, MessagesSquare, ShoppingBag, Siren } from 'lucide-react';
import type { SelectOption } from '@/components/ui/select.types';
import type {
  DeliveryMethod,
  PublicBookingStatus,
  PublicCheckoutDeliveryOption,
  PublicCheckoutPaymentOption,
  PublicNavItem,
  StorefrontOrderStatus,
  StorefrontPaymentMethod,
} from './public.types';

export const PUBLIC_HEADER_NAV_ITEMS: readonly PublicNavItem[] = [
  { href: '/discover', label: 'Direktori', icon: Compass },
  { href: '/discover/products', label: 'Belanja', icon: ShoppingBag },
  { href: '/emergency', label: 'IGD 24 Jam', icon: Siren, urgent: true },
  { href: '/guides', label: 'Panduan', icon: BookOpen },
  { href: '/community', label: 'Komunitas', icon: MessagesSquare },
  { href: '/#pricing', label: 'Paket' },
  { href: '/#faq', label: 'FAQ' },
];

export const PUBLIC_NAV_ITEMS: readonly PublicNavItem[] = [
  { href: '/discover', label: 'Cari Petshop', icon: Compass },
  { href: '/discover/products', label: 'Belanja Produk', icon: ShoppingBag },
  { href: '/emergency', label: 'Darurat 24 Jam', icon: Siren, urgent: true },
  { href: '/community', label: 'Komunitas Hewan', icon: MessagesSquare },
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

export const PUBLIC_DISCOVER_SORT_OPTIONS: readonly SelectOption[] = [
  { value: '', label: 'Urutan Otomatis' },
  { value: 'open_nearest', label: 'Sedang Buka & Terdekat' },
  { value: 'nearest', label: 'Jarak Terdekat' },
  { value: 'rating', label: 'Rating Tertinggi' },
  { value: 'featured', label: 'Mitra Unggulan' },
];

export const COURIER_LABELS: Readonly<Record<string, string>> = {
  SELF_PICKUP: 'Ambil di Toko',
  BRANCH_DRIVER: 'Kurir Cabang',
  GOSEND: 'GoSend',
  GOJEK: 'Gojek',
  GRABEXPRESS: 'GrabExpress',
  GRAB: 'Grab',
  JNE: 'JNE',
  JNT: 'J&T Express',
  SICEPAT: 'SiCepat',
  PAXEL: 'Paxel',
  ANTERAJA: 'AnterAja',
  NINJA: 'Ninja Xpress',
  LALAMOVE: 'Lalamove',
  POS: 'Pos Indonesia',
  LION: 'Lion Parcel',
  TIKI: 'TIKI',
};

const COURIER_SERVICE_LABELS: Readonly<Record<string, string>> = {
  INSTANT: 'Instant',
  SAME_DAY: 'Same Day',
  INSTANT_CAR: 'Instant Car',
  REG: 'Reguler',
  BEST: 'Best',
  GOKIL: 'GOKIL',
  HALU: 'HALU',
  YES: 'YES',
  EZ: 'EZ',
};

export function formatCourierProviderLabel(rawProvider: string): string {
  const upper = rawProvider.trim().toUpperCase();
  if (!upper) return '-';
  if (COURIER_LABELS[upper]) return COURIER_LABELS[upper];
  const [company, service] = upper.split('__');
  const companyLabel = (company && COURIER_LABELS[company]) || company || upper;
  if (!service) return companyLabel;
  const serviceLabel =
    COURIER_SERVICE_LABELS[service] ||
    service
      .split('_')
      .map((part) => (part ? part[0] + part.slice(1).toLowerCase() : ''))
      .join(' ');
  return `${companyLabel} — ${serviceLabel}`;
}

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

export const STOREFRONT_TRUST_BADGE_LABELS: Readonly<Record<string, string>> = {
  RATING_TERBAIK: 'Rating Terbaik',
  BOOKING_24_7: 'Booking 24/7',
};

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

export const PUBLIC_CHECKOUT_INITIAL = {
  customer_name: '',
  customer_phone: '',
  customer_email: '',
  delivery_method: 'PICKUP' as DeliveryMethod,
  courier_provider: 'SELF_PICKUP',
  payment_method: 'QRIS_DYNAMIC' as StorefrontPaymentMethod,
  shipping_address: '',
  notes: '',
};

export const PUBLIC_REVIEW_INITIAL = {
  customer_name: '',
  rating: '5',
  source_reference: '',
  comment: '',
};

export const REVIEW_SOURCE_BADGE_MAP: Readonly<
  Record<string, { label: string; tone: 'ok' | 'warn' | 'forest' | 'neutral' }>
> = {
  GOOGLE_REVIEWS: { label: 'Google Reviews', tone: 'warn' },
  ONLINE_ORDER: { label: 'Pembeli Terverifikasi', tone: 'ok' },
  ONLINE_BOOKING: { label: 'Booking Terverifikasi', tone: 'ok' },
  CLINIC_VISIT: { label: 'Pasien Terverifikasi', tone: 'ok' },
  POS_SALE: { label: 'Transaksi Kasir Terverifikasi', tone: 'ok' },
  STOREFRONT: { label: 'Pelanggan Cabang', tone: 'forest' },
  UNVERIFIED_VISITOR: { label: 'Ulasan Pengunjung', tone: 'neutral' },
};

export const DISCOVER_PAGE_SIZE_OPTIONS: readonly SelectOption[] = [
  { value: '4', label: '4 / halaman' },
  { value: '8', label: '8 / halaman' },
  { value: '12', label: '12 / halaman' },
  { value: '20', label: '20 / halaman' },
];

export const EMERGENCY_PAGE_SIZE_OPTIONS: readonly SelectOption[] = [
  { value: '4', label: '4 / halaman' },
  { value: '8', label: '8 / halaman' },
  { value: '12', label: '12 / halaman' },
];

export const PRODUCT_PAGE_SIZE_OPTIONS: readonly SelectOption[] = [
  { value: '6', label: '6 / halaman' },
  { value: '9', label: '9 / halaman' },
  { value: '12', label: '12 / halaman' },
  { value: '24', label: '24 / halaman' },
];

export const DEFAULT_PUBLIC_SPECIES_OPTIONS: readonly SelectOption[] = [
  { value: 'Kucing', label: 'Kucing' },
  { value: 'Anjing', label: 'Anjing' },
];

export const FALLBACK_DELIVERY_OPTIONS: readonly PublicCheckoutDeliveryOption[] = [
  {
    method: 'PICKUP',
    label: 'Ambil Sendiri di Toko (Gratis)',
    description: 'Pesanan diambil langsung di kasir cabang.',
    couriers: [
      {
        provider: 'SELF_PICKUP',
        label: 'Ambil Sendiri di Cabang',
        eta_label: 'Siap diambil ±30 menit',
        estimated_fee: '0',
        source: 'BRANCH',
      },
    ],
  },
];

export const FALLBACK_PAYMENT_OPTIONS: readonly PublicCheckoutPaymentOption[] = [
  {
    method: 'PAY_ON_DELIVERY',
    label: 'Bayar di Lokasi (Khusus Ambil di Toko)',
    description: 'Bayar langsung di kasir saat mengambil pesanan di cabang.',
    provider_label: null,
    allowed_delivery_methods: ['PICKUP'],
  },
];

export const STOREFRONT_SETTLEMENT_METHOD_OPTIONS = [
  { value: 'CASH', label: 'Tunai (Laci Kasir)', desc: 'Dicatat ke sesi kasir aktif' },
  { value: 'QRIS', label: 'QRIS Cabang', desc: 'Scan QRIS di meja kasir' },
  { value: 'CARD', label: 'Kartu / EDC', desc: 'Debit atau kredit mesin EDC' },
  { value: 'BANK_TRANSFER', label: 'Transfer Bank', desc: 'Rekening resmi cabang' },
  { value: 'EWALLET', label: 'E-Wallet', desc: 'GoPay, OVO, DANA, ShopeePay' },
] as const;
