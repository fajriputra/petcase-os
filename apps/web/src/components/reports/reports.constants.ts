import type { ReportExportDataset } from './reports.types';

export const REPORT_EXPORT_DATASETS: ReadonlyArray<{
  dataset: ReportExportDataset;
  label: string;
}> = [
  { dataset: 'revenue', label: 'Unduh Ringkasan Cabang (CSV/Excel)' },
  { dataset: 'inventory', label: 'Unduh Valuasi & Reservasi Stok' },
  { dataset: 'ecommerce', label: 'Unduh Pesanan Toko Online' },
  { dataset: 'lab', label: 'Unduh Order Laboratorium' },
];
