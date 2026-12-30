import { getTodayWibDate, type CreateExpenseValues, type CreateVoucherValues } from './finance.schemas';
import type { LoyaltyTierConfig } from './finance.types';

export const FINANCE_TABS = [
  { id: 'invoices', label: 'Faktur & Tagihan', permission: 'finance.invoice.read' },
  { id: 'expenses', label: 'Biaya Operasional', permission: 'finance.payment.record' },
  {
    id: 'promo-loyalty',
    label: 'Promo & Loyalitas',
    permission: ['promo.voucher.manage', 'loyalty.manage'] as const,
    entitlement: 'module.loyalty',
  },
] as const;

export type FinanceTabId = (typeof FINANCE_TABS)[number]['id'];

export const FINANCE_SECTION_META = {
  invoices: {
    title: 'Faktur & Tagihan',
    description: 'Pantau, terbitkan, cetak A4, dan kelola seluruh faktur penagihan cabang.',
    permission: 'finance.invoice.read',
    entitlement: undefined,
  },
  expenses: {
    title: 'Biaya Operasional',
    description:
      'Catat pengeluaran operasional cabang yang terhubung otomatis ke Bagan Akun (COA) beban.',
    permission: 'finance.payment.record',
    entitlement: undefined,
  },
  vouchers: {
    title: 'Voucher Promo',
    description:
      'Kelola kode diskon persentase atau nominal tetap per cabang lengkap dengan batas kuota.',
    permission: ['promo.voucher.manage', 'loyalty.manage'] as const,
    entitlement: 'module.loyalty',
  },
  loyalty: {
    title: 'Program Loyalitas',
    description:
      'Atur skema perolehan poin belanja dan tingkatan level member (Bronze hingga Platinum).',
    permission: ['loyalty.manage', 'promo.voucher.manage'] as const,
    entitlement: 'module.loyalty',
  },
} as const;

export type FinanceSectionId = keyof typeof FINANCE_SECTION_META;

export const POS_PAYMENT_METHOD_OPTIONS = [
  { value: 'CASH', label: 'Tunai (Wajib Sesi Kas)' },
  { value: 'QRIS', label: 'QRIS' },
  { value: 'CARD', label: 'Kartu Debit / Kredit' },
  { value: 'BANK_TRANSFER', label: 'Transfer Bank' },
  { value: 'EWALLET', label: 'E-Wallet' },
] as const;

export const INVOICE_STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Draf',
  ISSUED: 'Diterbitkan',
  PARTIALLY_PAID: 'Dibayar sebagian',
  PAID: 'Lunas',
  VOIDED: 'Dibatalkan (Void)',
  REFUNDED: 'Dikembalikan',
};

export const INVOICE_STATUS_FILTER_OPTIONS = [
  { value: '', label: 'Semua status faktur' },
  { value: 'DRAFT', label: 'Draf' },
  { value: 'ISSUED', label: 'Diterbitkan' },
  { value: 'PARTIALLY_PAID', label: 'Dibayar sebagian' },
  { value: 'PAID', label: 'Lunas' },
  { value: 'VOIDED', label: 'Dibatalkan (Void)' },
  { value: 'REFUNDED', label: 'Dikembalikan' },
] as const;

export const EXPENSE_CREATE_INITIAL: CreateExpenseValues = {
  category: '',
  description: '',
  amount: '',
  incurred_date: '',
  vendor_name: '',
};

export function createExpenseInitialValues(): CreateExpenseValues {
  return {
    category: '',
    description: '',
    amount: '',
    incurred_date: getTodayWibDate(),
    vendor_name: '',
  };
}

export const VOUCHER_CREATE_INITIAL: CreateVoucherValues = {
  code: '',
  name: '',
  branch_id: '',
  discount_type: 'PERCENTAGE',
  discount_value: '',
  max_discount_amount: '',
  min_order_amount: '',
  usage_limit_total: '',
  usage_limit_per_customer: '',
  starts_at: '',
  ends_at: '',
  is_active: true,
};

export function createVoucherInitialValues(): CreateVoucherValues {
  return {
    ...VOUCHER_CREATE_INITIAL,
    starts_at: getTodayWibDate(),
    ends_at: '',
  };
}

export const DEFAULT_LOYALTY_TIERS: LoyaltyTierConfig[] = [
  {
    code: 'BRONZE',
    name: 'Bronze',
    min_points: 0,
    discount_percent: 0,
    perk_label: 'Member reguler',
  },
  {
    code: 'SILVER',
    name: 'Silver',
    min_points: 100,
    discount_percent: 5,
    perk_label: 'Diskon 5% POS & prioritas antrean',
  },
  {
    code: 'GOLD',
    name: 'Gold',
    min_points: 300,
    discount_percent: 10,
    perk_label: 'Diskon 10% POS & gratis potong kuku',
  },
  {
    code: 'PLATINUM',
    name: 'Platinum',
    min_points: 750,
    discount_percent: 15,
    perk_label: 'Diskon 15% POS & VIP check-in',
  },
];
