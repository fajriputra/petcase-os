import {
  Building2,
  Home,
  Scissors,
  ShoppingBag,
  Siren,
  Stethoscope,
} from 'lucide-react';
import type {
  HomeCategoryShortcut,
  HomePricingComparisonRow,
  HomeQuickFilter,
} from './home.types';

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

export const HOME_QUICK_FILTERS: readonly HomeQuickFilter[] = [
  { id: 'all', label: 'Semua Mitra' },
  { id: 'emergency', label: 'IGD 24 Jam' },
  { id: 'ecommerce', label: 'Toko Online & Kurir' },
  { id: 'clinic', label: 'Klinik Hewan' },
  { id: 'petshop', label: 'Petshop' },
];

export const HOME_PRICING_COMPARISON: readonly HomePricingComparisonRow[] = [
  {
    feature: 'Batas Cabang Operasional',
    starter: '—',
    professional: '—',
    enterprise: '—',
  },
  {
    feature: 'Batas Anggota Tim & Dokter',
    starter: '—',
    professional: '—',
    enterprise: '—',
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
    starter: '—',
    professional: '—',
    enterprise: '—',
    hardwareTierRow: true,
  },
  {
    feature: 'Publikasi Artikel Edukasi & Akun Resmi Komunitas Cabang',
    starter: true,
    professional: true,
    enterprise: true,
  },
];

export const HOME_DEFAULT_COOLPAY_BADGES: readonly string[] = [
  'QRIS Dinamis',
  'Virtual Account (BCA, Mandiri, BNI, BRI, CIMB Niaga, Sampoerna, Sinarmas)',
  'Alfamart & Alfamidi',
  'Pos Indonesia, Pegadaian & Dan+Dan',
];
