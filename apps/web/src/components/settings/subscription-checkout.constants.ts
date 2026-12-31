import type { SubscriptionInvoiceHistoryItem } from '@/components/settings/settings.types';
import type { SelectOption } from '@/components/ui/select.types';

export const SUBSCRIPTION_INTERVAL_OPTIONS: readonly SelectOption[] = [
  { value: 'MONTHLY', label: 'Bulanan' },
  { value: 'YEARLY', label: 'Tahunan (Hemat 2 Bulan)' },
];

export const COOLPAY_RETAIL_MAX_AMOUNT = 2_500_000;

export const SUBSCRIPTION_PAYMENT_METHOD_OPTIONS: readonly SelectOption[] = [
  { value: 'QRIS', label: 'QRIS Dinamis (Semua Bank & E-Wallet)' },
  { value: 'VA_BCA', label: 'Virtual Account BCA' },
  { value: 'VA_MANDIRI', label: 'Virtual Account Mandiri' },
  { value: 'VA_BNI', label: 'Virtual Account BNI' },
  { value: 'VA_BRI', label: 'Virtual Account BRI (BRIVA)' },
  { value: 'VA_CIMB', label: 'Virtual Account CIMB Niaga' },
  { value: 'VA_BSS', label: 'Virtual Account Bank Sahabat Sampoerna' },
  { value: 'VA_SINARMAS', label: 'Virtual Account Bank Sinarmas' },
  { value: 'RETAIL_ALFAMART', label: 'Alfamart' },
  { value: 'RETAIL_ALFAMIDI', label: 'Alfamidi' },
  { value: 'RETAIL_POS_INDONESIA', label: 'Pos Indonesia' },
  { value: 'RETAIL_PEGADAIAN', label: 'Pegadaian' },
  { value: 'RETAIL_DANDAN', label: 'Dan+Dan' },
];

export const INVOICE_STATUS_BADGE_MAP: Readonly<
  Record<
    SubscriptionInvoiceHistoryItem['status'],
    { label: string; tone: 'ok' | 'warn' | 'danger' | 'neutral' }
  >
> = {
  SETTLEMENT: { label: 'Lunas (Settlement)', tone: 'ok' },
  PENDING: { label: 'Menunggu Pembayaran', tone: 'warn' },
  EXPIRED: { label: 'Kedaluwarsa', tone: 'neutral' },
  CANCELLED: { label: 'Dibatalkan', tone: 'neutral' },
  DENY: { label: 'Ditolak', tone: 'danger' },
};

export const SUBSCRIPTION_PLAN_LABEL_MAP: Readonly<Record<string, string>> = {
  PETSHOP_STARTER: 'Petshop & Grooming Starter',
  CLINIC_PRO: 'Klinik Hewan Pro',
  HOSPITAL_ENTERPRISE: 'Rumah Sakit & Jaringan',
};
