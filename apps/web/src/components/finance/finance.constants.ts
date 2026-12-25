import type { CreateExpenseValues, CreateVoucherValues } from './finance.schemas';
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
  vendor_name: '',
};

export const VOUCHER_CREATE_INITIAL: CreateVoucherValues = {
  code: '',
  name: '',
  branch_id: '',
  discount_type: 'PERCENTAGE',
  discount_value: '10',
  min_order_amount: '',
  usage_limit_total: '',
  usage_limit_per_customer: '',
  starts_at: '2026-01-01',
  ends_at: '2027-12-31',
};

export const DEFAULT_LOYALTY_TIERS: LoyaltyTierConfig[] = [
  {
    code: 'BRONZE',
    name: 'Bronze',
    min_points: 0,
    discount_percent: 0,
    perk_label: 'Kumpulkan 1 poin tiap transaksi',
  },
  {
    code: 'SILVER',
    name: 'Silver',
    min_points: 200,
    discount_percent: 3,
    perk_label: 'Diskon member otomatis 3% di POS',
  },
  {
    code: 'GOLD',
    name: 'Gold',
    min_points: 500,
    discount_percent: 5,
    perk_label: 'Diskon member 5% + prioritas grooming',
  },
  {
    code: 'PLATINUM',
    name: 'Platinum',
    min_points: 1000,
    discount_percent: 10,
    perk_label: 'Diskon member 10% + konsultasi prioritas',
  },
];
