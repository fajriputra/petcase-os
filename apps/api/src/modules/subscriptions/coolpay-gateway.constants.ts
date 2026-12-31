import type { CoolpayPaymentMethodOption, SubscriptionPaymentMethod } from './subscriptions.types';

export const COOLPAY_DEFAULT_BASE_URL = 'https://api.coolpay.id';
export const COOLPAY_HTTP_TIMEOUT_MS = 10_000;
export const COOLPAY_DB_METHODS_CACHE_TTL_MS = 30_000;
export const COOLPAY_UPSTREAM_METHODS_CACHE_TTL_MS = 60_000;

export const COOLPAY_MIN_AMOUNT = 10_000;
export const COOLPAY_RETAIL_MAX_AMOUNT = 2_500_000;
export const COOLPAY_STANDARD_MAX_AMOUNT = 100_000_000;

export const COOLPAY_QRIS_EXPIRES_IN_SECONDS = 1800; // 30 menit
export const COOLPAY_VA_EXPIRES_IN_SECONDS = 7200; // 2 jam
export const COOLPAY_RETAIL_EXPIRES_IN_SECONDS = 10800; // 3 jam

export interface CoolpayMethodMeta {
  coolpayCode: string;
  bank: string | null;
  vaPrefix: string | null;
  expiresInSeconds: number;
  minAmount: number;
  maxAmount: number;
  feeLabel: string;
  retailOutletLabel?: string;
}

export const COOLPAY_METHOD_META: Record<SubscriptionPaymentMethod, CoolpayMethodMeta> = {
  QRIS: {
    coolpayCode: 'qris',
    bank: null,
    vaPrefix: null,
    expiresInSeconds: COOLPAY_QRIS_EXPIRES_IN_SECONDS,
    minAmount: COOLPAY_MIN_AMOUNT,
    maxAmount: COOLPAY_STANDARD_MAX_AMOUNT,
    feeLabel: '0,7% + Rp 300',
  },
  VA_BCA: {
    coolpayCode: 'va_bca',
    bank: 'BCA',
    vaPrefix: '3901',
    expiresInSeconds: COOLPAY_VA_EXPIRES_IN_SECONDS,
    minAmount: COOLPAY_MIN_AMOUNT,
    maxAmount: COOLPAY_STANDARD_MAX_AMOUNT,
    feeLabel: 'Rp 4.500',
  },
  VA_MANDIRI: {
    coolpayCode: 'va_mandiri',
    bank: 'MANDIRI',
    vaPrefix: '70012',
    expiresInSeconds: COOLPAY_VA_EXPIRES_IN_SECONDS,
    minAmount: COOLPAY_MIN_AMOUNT,
    maxAmount: COOLPAY_STANDARD_MAX_AMOUNT,
    feeLabel: 'Rp 3.500',
  },
  VA_BNI: {
    coolpayCode: 'va_bni',
    bank: 'BNI',
    vaPrefix: '8277',
    expiresInSeconds: COOLPAY_VA_EXPIRES_IN_SECONDS,
    minAmount: COOLPAY_MIN_AMOUNT,
    maxAmount: COOLPAY_STANDARD_MAX_AMOUNT,
    feeLabel: 'Rp 3.500',
  },
  VA_BRI: {
    coolpayCode: 'va_bri',
    bank: 'BRI',
    vaPrefix: '2621',
    expiresInSeconds: COOLPAY_VA_EXPIRES_IN_SECONDS,
    minAmount: COOLPAY_MIN_AMOUNT,
    maxAmount: COOLPAY_STANDARD_MAX_AMOUNT,
    feeLabel: 'Rp 3.500',
  },
  VA_CIMB: {
    coolpayCode: 'va_cimb',
    bank: 'CIMB',
    vaPrefix: '8059',
    expiresInSeconds: COOLPAY_VA_EXPIRES_IN_SECONDS,
    minAmount: COOLPAY_MIN_AMOUNT,
    maxAmount: COOLPAY_STANDARD_MAX_AMOUNT,
    feeLabel: 'Rp 3.500',
  },
  VA_BSS: {
    coolpayCode: 'va_bss',
    bank: 'BSS',
    vaPrefix: '8855',
    expiresInSeconds: COOLPAY_VA_EXPIRES_IN_SECONDS,
    minAmount: COOLPAY_MIN_AMOUNT,
    maxAmount: COOLPAY_STANDARD_MAX_AMOUNT,
    feeLabel: 'Rp 3.500',
  },
  VA_SINARMAS: {
    coolpayCode: 'va_sinarmas',
    bank: 'SINARMAS',
    vaPrefix: '8891',
    expiresInSeconds: COOLPAY_VA_EXPIRES_IN_SECONDS,
    minAmount: COOLPAY_MIN_AMOUNT,
    maxAmount: COOLPAY_STANDARD_MAX_AMOUNT,
    feeLabel: 'Rp 3.500',
  },
  RETAIL_ALFAMART: {
    coolpayCode: 'retail_alfamart',
    bank: null,
    vaPrefix: null,
    expiresInSeconds: COOLPAY_RETAIL_EXPIRES_IN_SECONDS,
    minAmount: COOLPAY_MIN_AMOUNT,
    maxAmount: COOLPAY_RETAIL_MAX_AMOUNT,
    feeLabel: 'Rp 5.000',
    retailOutletLabel: 'Alfamart',
  },
  RETAIL_ALFAMIDI: {
    coolpayCode: 'retail_alfamidi',
    bank: null,
    vaPrefix: null,
    expiresInSeconds: COOLPAY_RETAIL_EXPIRES_IN_SECONDS,
    minAmount: COOLPAY_MIN_AMOUNT,
    maxAmount: COOLPAY_RETAIL_MAX_AMOUNT,
    feeLabel: 'Rp 5.000',
    retailOutletLabel: 'Alfamidi',
  },
  RETAIL_POS_INDONESIA: {
    coolpayCode: 'retail_pos_indonesia',
    bank: null,
    vaPrefix: null,
    expiresInSeconds: COOLPAY_RETAIL_EXPIRES_IN_SECONDS,
    minAmount: COOLPAY_MIN_AMOUNT,
    maxAmount: COOLPAY_RETAIL_MAX_AMOUNT,
    feeLabel: 'Rp 5.000',
    retailOutletLabel: 'Pos Indonesia',
  },
  RETAIL_PEGADAIAN: {
    coolpayCode: 'retail_pegadaian',
    bank: null,
    vaPrefix: null,
    expiresInSeconds: COOLPAY_RETAIL_EXPIRES_IN_SECONDS,
    minAmount: COOLPAY_MIN_AMOUNT,
    maxAmount: COOLPAY_RETAIL_MAX_AMOUNT,
    feeLabel: 'Rp 5.000',
    retailOutletLabel: 'Pegadaian',
  },
  RETAIL_DANDAN: {
    coolpayCode: 'retail_dandan',
    bank: null,
    vaPrefix: null,
    expiresInSeconds: COOLPAY_RETAIL_EXPIRES_IN_SECONDS,
    minAmount: COOLPAY_MIN_AMOUNT,
    maxAmount: COOLPAY_RETAIL_MAX_AMOUNT,
    feeLabel: 'Rp 5.000',
    retailOutletLabel: 'Dan+Dan',
  },
};

export const COOLPAY_PAYMENT_METHOD_CATALOG: readonly CoolpayPaymentMethodOption[] = [
  {
    code: 'QRIS',
    label: 'QRIS Dinamis (Semua Bank & E-Wallet)',
    group: 'QRIS',
    description:
      'Scan QR dari BCA Mobile, Livin, GoPay, OVO, DANA, ShopeePay & aplikasi QRIS lain.',
    fee_label: COOLPAY_METHOD_META.QRIS.feeLabel,
    min_amount: COOLPAY_METHOD_META.QRIS.minAmount,
    max_amount: COOLPAY_METHOD_META.QRIS.maxAmount,
    expires_in_seconds: COOLPAY_METHOD_META.QRIS.expiresInSeconds,
  },
  {
    code: 'VA_BCA',
    label: 'Virtual Account BCA',
    group: 'Virtual Account Bank',
    description: 'Transfer ke nomor Virtual Account BCA via myBCA, BCA Mobile, atau ATM BCA.',
    fee_label: COOLPAY_METHOD_META.VA_BCA.feeLabel,
    min_amount: COOLPAY_METHOD_META.VA_BCA.minAmount,
    max_amount: COOLPAY_METHOD_META.VA_BCA.maxAmount,
    expires_in_seconds: COOLPAY_METHOD_META.VA_BCA.expiresInSeconds,
  },
  {
    code: 'VA_MANDIRI',
    label: 'Virtual Account Mandiri',
    group: 'Virtual Account Bank',
    description:
      "Transfer ke nomor Virtual Account Mandiri melalui Livin' by Mandiri atau ATM Mandiri.",
    fee_label: COOLPAY_METHOD_META.VA_MANDIRI.feeLabel,
    min_amount: COOLPAY_METHOD_META.VA_MANDIRI.minAmount,
    max_amount: COOLPAY_METHOD_META.VA_MANDIRI.maxAmount,
    expires_in_seconds: COOLPAY_METHOD_META.VA_MANDIRI.expiresInSeconds,
  },
  {
    code: 'VA_BNI',
    label: 'Virtual Account BNI',
    group: 'Virtual Account Bank',
    description: 'Transfer ke Virtual Account BNI melalui wondr / BNI Mobile Banking atau ATM BNI.',
    fee_label: COOLPAY_METHOD_META.VA_BNI.feeLabel,
    min_amount: COOLPAY_METHOD_META.VA_BNI.minAmount,
    max_amount: COOLPAY_METHOD_META.VA_BNI.maxAmount,
    expires_in_seconds: COOLPAY_METHOD_META.VA_BNI.expiresInSeconds,
  },
  {
    code: 'VA_BRI',
    label: 'Virtual Account BRI (BRIVA)',
    group: 'Virtual Account Bank',
    description: 'Transfer ke nomor BRIVA melalui aplikasi BRImo, Internet Banking, atau ATM BRI.',
    fee_label: COOLPAY_METHOD_META.VA_BRI.feeLabel,
    min_amount: COOLPAY_METHOD_META.VA_BRI.minAmount,
    max_amount: COOLPAY_METHOD_META.VA_BRI.maxAmount,
    expires_in_seconds: COOLPAY_METHOD_META.VA_BRI.expiresInSeconds,
  },
  {
    code: 'VA_CIMB',
    label: 'Virtual Account CIMB Niaga',
    group: 'Virtual Account Bank',
    description: 'Transfer ke Virtual Account CIMB Niaga melalui OCTO Mobile atau ATM CIMB Niaga.',
    fee_label: COOLPAY_METHOD_META.VA_CIMB.feeLabel,
    min_amount: COOLPAY_METHOD_META.VA_CIMB.minAmount,
    max_amount: COOLPAY_METHOD_META.VA_CIMB.maxAmount,
    expires_in_seconds: COOLPAY_METHOD_META.VA_CIMB.expiresInSeconds,
  },
  {
    code: 'VA_BSS',
    label: 'Virtual Account Bank Sahabat Sampoerna',
    group: 'Virtual Account Bank',
    description:
      'Transfer ke Virtual Account Bank Sahabat Sampoerna via mobile banking atau jaringan ATM Bersama.',
    fee_label: COOLPAY_METHOD_META.VA_BSS.feeLabel,
    min_amount: COOLPAY_METHOD_META.VA_BSS.minAmount,
    max_amount: COOLPAY_METHOD_META.VA_BSS.maxAmount,
    expires_in_seconds: COOLPAY_METHOD_META.VA_BSS.expiresInSeconds,
  },
  {
    code: 'VA_SINARMAS',
    label: 'Virtual Account Bank Sinarmas',
    group: 'Virtual Account Bank',
    description:
      'Transfer ke Virtual Account Bank Sinarmas melalui SimobiPlus atau ATM jaringan Bersama.',
    fee_label: COOLPAY_METHOD_META.VA_SINARMAS.feeLabel,
    min_amount: COOLPAY_METHOD_META.VA_SINARMAS.minAmount,
    max_amount: COOLPAY_METHOD_META.VA_SINARMAS.maxAmount,
    expires_in_seconds: COOLPAY_METHOD_META.VA_SINARMAS.expiresInSeconds,
  },
  {
    code: 'RETAIL_ALFAMART',
    label: 'Alfamart',
    group: 'Gerai Retail',
    description: 'Tunjukkan kode pembayaran ke kasir gerai Alfamart terdekat (maks Rp 2.500.000).',
    fee_label: COOLPAY_METHOD_META.RETAIL_ALFAMART.feeLabel,
    min_amount: COOLPAY_METHOD_META.RETAIL_ALFAMART.minAmount,
    max_amount: COOLPAY_METHOD_META.RETAIL_ALFAMART.maxAmount,
    expires_in_seconds: COOLPAY_METHOD_META.RETAIL_ALFAMART.expiresInSeconds,
  },
  {
    code: 'RETAIL_ALFAMIDI',
    label: 'Alfamidi',
    group: 'Gerai Retail',
    description: 'Tunjukkan kode pembayaran ke kasir gerai Alfamidi terdekat (maks Rp 2.500.000).',
    fee_label: COOLPAY_METHOD_META.RETAIL_ALFAMIDI.feeLabel,
    min_amount: COOLPAY_METHOD_META.RETAIL_ALFAMIDI.minAmount,
    max_amount: COOLPAY_METHOD_META.RETAIL_ALFAMIDI.maxAmount,
    expires_in_seconds: COOLPAY_METHOD_META.RETAIL_ALFAMIDI.expiresInSeconds,
  },
  {
    code: 'RETAIL_POS_INDONESIA',
    label: 'Pos Indonesia',
    group: 'Gerai Retail',
    description:
      'Tunjukkan kode pembayaran di loket Kantor Pos Indonesia terdekat (maks Rp 2.500.000).',
    fee_label: COOLPAY_METHOD_META.RETAIL_POS_INDONESIA.feeLabel,
    min_amount: COOLPAY_METHOD_META.RETAIL_POS_INDONESIA.minAmount,
    max_amount: COOLPAY_METHOD_META.RETAIL_POS_INDONESIA.maxAmount,
    expires_in_seconds: COOLPAY_METHOD_META.RETAIL_POS_INDONESIA.expiresInSeconds,
  },
  {
    code: 'RETAIL_PEGADAIAN',
    label: 'Pegadaian',
    group: 'Gerai Retail',
    description: 'Tunjukkan kode pembayaran di outlet Pegadaian terdekat (maks Rp 2.500.000).',
    fee_label: COOLPAY_METHOD_META.RETAIL_PEGADAIAN.feeLabel,
    min_amount: COOLPAY_METHOD_META.RETAIL_PEGADAIAN.minAmount,
    max_amount: COOLPAY_METHOD_META.RETAIL_PEGADAIAN.maxAmount,
    expires_in_seconds: COOLPAY_METHOD_META.RETAIL_PEGADAIAN.expiresInSeconds,
  },
  {
    code: 'RETAIL_DANDAN',
    label: 'Dan+Dan',
    group: 'Gerai Retail',
    description: 'Tunjukkan kode pembayaran ke kasir gerai Dan+Dan terdekat (maks Rp 2.500.000).',
    fee_label: COOLPAY_METHOD_META.RETAIL_DANDAN.feeLabel,
    min_amount: COOLPAY_METHOD_META.RETAIL_DANDAN.minAmount,
    max_amount: COOLPAY_METHOD_META.RETAIL_DANDAN.maxAmount,
    expires_in_seconds: COOLPAY_METHOD_META.RETAIL_DANDAN.expiresInSeconds,
  },
];
