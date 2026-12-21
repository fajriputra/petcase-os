import type { SelectOption } from '@/components/ui/select.types';

export const SUBSCRIPTION_INTERVAL_OPTIONS: readonly SelectOption[] = [
  { value: 'MONTHLY', label: 'Bulanan' },
  { value: 'YEARLY', label: 'Tahunan (Hemat 2 Bulan)' },
];

export const SUBSCRIPTION_PAYMENT_METHOD_OPTIONS: readonly SelectOption[] = [
  { value: 'QRIS', label: 'QRIS Dinamis' },
  { value: 'VA_BCA', label: 'Virtual Account BCA' },
  { value: 'VA_MANDIRI', label: 'Virtual Account Mandiri' },
  { value: 'VA_BNI', label: 'Virtual Account BNI' },
  { value: 'VA_BRI', label: 'Virtual Account BRI' },
];

export const SUBSCRIPTION_PROVIDER_OPTIONS: readonly SelectOption[] = [
  { value: 'MIDTRANS', label: 'Midtrans Core API' },
  { value: 'XENDIT', label: 'Xendit Payment Gateway' },
];
