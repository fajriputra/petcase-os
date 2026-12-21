export const ACCOUNTING_TABS = [
  { id: 'coa', label: 'Bagan Akun (COA)' },
  { id: 'journals', label: 'Jurnal Umum Double-Entry' },
  { id: 'reports', label: 'Neraca Saldo, Laba Rugi & Neraca' },
  { id: 'efaktur', label: 'e-Faktur Pajak DJP' },
] as const;

export type AccountingTabId = (typeof ACCOUNTING_TABS)[number]['id'];

export const GL_ACCOUNT_TYPE_OPTIONS = [
  { value: 'ASSET', label: 'Aset (ASSET)' },
  { value: 'LIABILITY', label: 'Liabilitas (LIABILITY)' },
  { value: 'EQUITY', label: 'Ekuitas (EQUITY)' },
  { value: 'REVENUE', label: 'Pendapatan (REVENUE)' },
  { value: 'EXPENSE', label: 'Beban (EXPENSE)' },
];
