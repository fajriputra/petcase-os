import type { SelectOption } from '@/components/ui/select.types';

export const INTELLIGENCE_TABS = [
  { id: 'ai', label: 'Asisten AI Terkendali' },
  { id: 'forecast', label: 'Peramalan Stok (Demand Forecasting)' },
  { id: 'edi', label: 'EDI Pemasok' },
] as const;

export type IntelligenceTabId = (typeof INTELLIGENCE_TABS)[number]['id'];

export const INTELLIGENCE_SECTION_META = {
  ai: {
    title: 'Asisten AI Terkendali',
    description:
      'Susun draf SOAP, ringkasan pulang, dan balasan pelanggan dengan tanda air verifikasi manusia & audit permanen.',
  },
  forecast: {
    title: 'Peramalan Stok',
    description:
      'Hitung rata-rata pemakaian harian dan rekomendasi jumlah pemesanan (PO) otomatis berbasis data stok aktual.',
  },
  edi: {
    title: 'EDI Pemasok',
    description:
      'Kelola pertukaran dokumen elektronik (PO Keluar, ASN Masuk & Faktur Pemasok) secara terstruktur.',
  },
} as const;

export const AI_ASSIST_KIND_OPTIONS: readonly SelectOption<string>[] = [
  { value: 'SOAP_DRAFT', label: 'Draf Rekam Medis SOAP' },
  { value: 'DISCHARGE_SUMMARY', label: 'Draf Ringkasan Pulang Pasien' },
  { value: 'CLINICAL_SUMMARY', label: 'Ikhtisar Kronologis Kasus' },
  { value: 'ADMIN_REPLY', label: 'Draf Balasan Admin / Pelanggan' },
];

export const AI_REVIEW_STATUS_OPTIONS: readonly SelectOption<string>[] = [
  { value: '', label: 'Semua status' },
  { value: 'DRAFT', label: 'Menunggu Verifikasi (Draf)' },
  { value: 'APPROVED', label: 'Disetujui' },
  { value: 'REJECTED', label: 'Ditolak' },
];

export const EDI_DIRECTION_OPTIONS: readonly SelectOption<string>[] = [
  { value: '', label: 'Semua arah' },
  { value: 'OUTBOUND', label: 'Keluar (Outbound)' },
  { value: 'INBOUND', label: 'Masuk (Inbound)' },
];

export const EDI_MESSAGE_TYPE_OPTIONS: readonly SelectOption<string>[] = [
  { value: '', label: 'Semua jenis' },
  { value: 'PO_OUTBOUND', label: 'PO Keluar' },
  { value: 'ASN_INBOUND', label: 'ASN Masuk' },
  { value: 'INVOICE_INBOUND', label: 'Faktur Masuk' },
];

export const EDI_INBOUND_TYPE_OPTIONS: readonly SelectOption<'ASN_INBOUND' | 'INVOICE_INBOUND'>[] =
  [
    { value: 'ASN_INBOUND', label: 'ASN Masuk (Pemberitahuan Pengiriman)' },
    { value: 'INVOICE_INBOUND', label: 'Faktur Masuk (Tagihan Pemasok)' },
  ];

export const EDI_STATUS_FILTER_OPTIONS: readonly SelectOption<string>[] = [
  { value: '', label: 'Semua status' },
  { value: 'SENT', label: 'Terkirim' },
  { value: 'RECEIVED', label: 'Diterima' },
  { value: 'ACKNOWLEDGED', label: 'Dikonfirmasi Pemasok' },
  { value: 'DISCREPANCY', label: 'Selisih Dokumen' },
  { value: 'PROCESSED', label: 'Diproses' },
];

export const EDI_INBOUND_STATUS_OPTIONS: readonly SelectOption<
  'RECEIVED' | 'ACKNOWLEDGED' | 'DISCREPANCY' | 'PROCESSED'
>[] = [
  { value: 'RECEIVED', label: 'Diterima' },
  { value: 'ACKNOWLEDGED', label: 'Dikonfirmasi Pemasok' },
  { value: 'DISCREPANCY', label: 'Selisih Dokumen' },
  { value: 'PROCESSED', label: 'Diproses' },
];
