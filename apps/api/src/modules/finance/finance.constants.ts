export const PAYMENT_METHODS = [
  'CASH',
  'CARD',
  'BANK_TRANSFER',
  'QRIS',
  'EWALLET',
  'VIRTUAL_ACCOUNT',
  'INSURANCE',
  'OTHER',
] as const;

export const QRIS_MODES = ['STATIC', 'DYNAMIC'] as const;
export const INVOICE_STATUSES = [
  'DRAFT',
  'ISSUED',
  'PARTIALLY_PAID',
  'PAID',
  'VOIDED',
  'REFUNDED',
] as const;
export const CASH_MANUAL_MOVEMENT_TYPES = ['CASH_IN', 'CASH_OUT'] as const;
export const DISCOUNT_TYPES = ['PERCENTAGE', 'FIXED_AMOUNT'] as const;

export const CASH_SESSION_DOC_TYPE = 'CASH_SESSION';
export const SALE_DOC_TYPE = 'POS_SALE';
export const INVOICE_DOC_TYPE = 'INVOICE';
export const PAYMENT_DOC_TYPE = 'PAYMENT';
export const CREDIT_NOTE_DOC_TYPE = 'CREDIT_NOTE';

export const BILLING_SOURCE_TYPES = [
  'GROOMING',
  'ADMISSION',
  'EMERGENCY',
  'ENCOUNTER',
  'SURGERY',
  'LAB_ORDER',
] as const;

export const QUICK_BILL_PAYMENT_METHODS = [
  'CASH',
  'CARD',
  'BANK_TRANSFER',
  'EWALLET',
  'QRIS',
] as const;

export const WEBHOOK_DEFAULT_SECRET = 'petcare-dev-payment-webhook-secret';
