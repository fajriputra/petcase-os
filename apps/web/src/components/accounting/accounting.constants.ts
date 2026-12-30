export const ACCOUNTING_TABS = [
  { id: 'coa', label: 'Bagan Akun (COA)' },
  { id: 'journals', label: 'Jurnal Umum Double-Entry' },
  { id: 'reports', label: 'Neraca Saldo, Laba Rugi & Neraca' },
  { id: 'efaktur', label: 'e-Faktur Pajak DJP' },
] as const;

export type AccountingTabId = (typeof ACCOUNTING_TABS)[number]['id'];

export const ACCOUNTING_SECTION_META = {
  coa: {
    title: 'Bagan Akun (COA)',
    description:
      'Kelola daftar akun Aset, Liabilitas, Ekuitas, Pendapatan, dan Beban standar PSAK Indonesia.',
  },
  journals: {
    title: 'Jurnal Umum Double-Entry',
    description:
      'Catat, auto-post, posting permanen, dan balik jurnal buku besar yang selalu seimbang.',
  },
  reports: {
    title: 'Laporan Keuangan',
    description:
      'Pantau Laba Rugi, Neraca, dan Neraca Saldo berbasis jurnal terposting dengan cetak A4 & CSV.',
  },
  efaktur: {
    title: 'e-Faktur Pajak DJP',
    description:
      'Kelola penerbitan faktur pajak PPN DJP, tautkan ke faktur penjualan, dan ekspor file CSV.',
  },
} as const;

export const CORE_AUTOPOST_ACCOUNT_CODES = ['1101', '1103', '2102', '4101', '5201'] as const;

export const GL_ACCOUNT_TYPE_FILTER_OPTIONS = [
  { value: '', label: 'Semua tipe akun' },
  { value: 'ASSET', label: 'Aset (1xxx)' },
  { value: 'LIABILITY', label: 'Liabilitas (2xxx)' },
  { value: 'EQUITY', label: 'Ekuitas (3xxx)' },
  { value: 'REVENUE', label: 'Pendapatan (4xxx)' },
  { value: 'EXPENSE', label: 'Beban (5xxx)' },
] as const;

export const GL_ACCOUNT_TYPE_OPTIONS = [
  { value: 'ASSET', label: 'Aset (1xxx · Saldo Normal Debit)' },
  { value: 'LIABILITY', label: 'Liabilitas (2xxx · Saldo Normal Kredit)' },
  { value: 'EQUITY', label: 'Ekuitas (3xxx · Saldo Normal Kredit)' },
  { value: 'REVENUE', label: 'Pendapatan (4xxx · Saldo Normal Kredit)' },
  { value: 'EXPENSE', label: 'Beban (5xxx · Saldo Normal Debit)' },
] as const;

export const JOURNAL_STATUS_FILTER_OPTIONS = [
  { value: '', label: 'Semua status' },
  { value: 'DRAFT', label: 'Draf' },
  { value: 'POSTED', label: 'Diposting' },
  { value: 'REVERSED', label: 'Dibalik' },
] as const;

export const JOURNAL_SOURCE_FILTER_OPTIONS = [
  { value: '', label: 'Semua sumber' },
  { value: 'MANUAL', label: 'Manual' },
  { value: 'INVOICE', label: 'Faktur Penjualan' },
  { value: 'EXPENSE', label: 'Beban Operasional' },
  { value: 'REVERSAL', label: 'Jurnal Pembalik' },
] as const;

export const FINANCIAL_REPORT_TABS = [
  { id: 'profit-loss', label: 'Laba Rugi (P&L)' },
  { id: 'balance-sheet', label: 'Neraca (Balance Sheet)' },
  { id: 'trial-balance', label: 'Neraca Saldo (Trial Balance)' },
] as const;

export type FinancialReportTabId = (typeof FINANCIAL_REPORT_TABS)[number]['id'];

export const DATE_RANGE_PRESETS = [
  { id: 'this-month', label: 'Bulan Ini' },
  { id: 'last-month', label: 'Bulan Lalu' },
  { id: 'this-quarter', label: 'Kuartal Ini' },
  { id: 'this-year', label: 'Tahun Ini' },
] as const;

export type DateRangePresetId = (typeof DATE_RANGE_PRESETS)[number]['id'];

export const EFAKTUR_PPN_RATE_PRESETS = [
  { id: '11', label: '11%', rate: 0.11 },
  { id: '12', label: '12%', rate: 0.12 },
  { id: '0', label: 'Bebas / 0%', rate: 0 },
  { id: 'custom', label: 'Kustom', rate: null },
] as const;

export type EfakturPpnRatePresetId = (typeof EFAKTUR_PPN_RATE_PRESETS)[number]['id'];
