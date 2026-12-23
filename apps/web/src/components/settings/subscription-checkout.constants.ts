import type { SelectOption } from '@/components/ui/select.types';

export const SUBSCRIPTION_INTERVAL_OPTIONS: readonly SelectOption[] = [
  { value: 'MONTHLY', label: 'Bulanan' },
  { value: 'YEARLY', label: 'Tahunan (Hemat 2 Bulan)' },
];

export const SUBSCRIPTION_PAYMENT_METHOD_OPTIONS: readonly SelectOption[] = [
  { value: 'QRIS', label: 'QRIS Dinamis (Semua Bank & E-Wallet)' },
  { value: 'GOPAY', label: 'GoPay (QR / Aplikasi Gojek)' },
  { value: 'SHOPEEPAY', label: 'ShopeePay (Aplikasi Shopee)' },
  { value: 'VA_BCA', label: 'Virtual Account BCA' },
  { value: 'VA_MANDIRI', label: 'Mandiri Bill Payment (Virtual Account)' },
  { value: 'VA_BNI', label: 'Virtual Account BNI' },
  { value: 'VA_BRI', label: 'Virtual Account BRI (BRIVA)' },
  { value: 'VA_PERMATA', label: 'Virtual Account PermataBank' },
  { value: 'VA_CIMB', label: 'Virtual Account CIMB Niaga' },
  { value: 'CSTORE_ALFAMART', label: 'Alfamart / Alfamidi / Dan+Dan' },
  { value: 'CSTORE_INDOMARET', label: 'Indomaret / i.Saku' },
];
