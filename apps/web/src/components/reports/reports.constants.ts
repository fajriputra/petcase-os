import type { ReportExportDataset, ReportsDatePresetId } from './reports.types';

export const REPORT_EXPORT_DATASETS: ReadonlyArray<{
  dataset: ReportExportDataset;
  label: string;
}> = [
  { dataset: 'revenue', label: 'Unduh Ringkasan Cabang (CSV/Excel)' },
  { dataset: 'inventory', label: 'Unduh Valuasi & Reservasi Stok' },
  { dataset: 'ecommerce', label: 'Unduh Pesanan Toko Online' },
  { dataset: 'lab', label: 'Unduh Order Laboratorium' },
];

export const REPORTS_DATE_PRESETS: ReadonlyArray<{
  id: Exclude<ReportsDatePresetId, 'custom'>;
  label: string;
}> = [
  { id: '7d', label: '7 Hari' },
  { id: '30d', label: '30 Hari' },
  { id: 'this-month', label: 'Bulan Ini' },
  { id: '90d', label: '90 Hari' },
];

export const REPORTS_SECTION_META = {
  overview: {
    title: 'Ringkasan BI & Ekspor',
    description:
      'Analitik performa pendapatan, margin, perbandingan multi-cabang, dan ekspor laporan Excel/CSV.',
  },
  valuation: {
    title: 'Valuasi Stok Ritel',
    description:
      'Ringkasan nilai persediaan ritel berdasarkan harga jual aktif beserta saldo reservasi stok.',
  },
  'fifo-wac': {
    title: 'Valuasi HPP (FIFO/WAC)',
    description:
      'Rincian lapisan biaya perolehan persediaan metode FIFO dan Weighted Average Cost (WAC).',
  },
} as const;

export type ReportsSectionId = keyof typeof REPORTS_SECTION_META;
