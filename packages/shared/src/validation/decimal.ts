import { z } from 'zod';

export const MONEY_DECIMAL_REGEX = /^-?\d+(\.\d{1,4})?$/;
export const QUANTITY_DECIMAL_REGEX = /^-?\d+(\.\d{1,6})?$/;
export const WEIGHT_DECIMAL_REGEX = /^\d+(\.\d{1,4})?$/;
export const RATE_DECIMAL_REGEX = /^\d+(\.\d{1,8})?$/;

export const MoneyDecimalSchema = z
  .string()
  .regex(
    MONEY_DECIMAL_REGEX,
    'Nominal uang wajib berupa string desimal basis-10 (maks. 4 desimal)',
  );

export const QuantityDecimalSchema = z
  .string()
  .regex(
    QUANTITY_DECIMAL_REGEX,
    'Kuantitas wajib berupa string desimal basis-10 (maks. 6 desimal)',
  );

export const WeightDecimalSchema = z
  .string()
  .regex(WEIGHT_DECIMAL_REGEX, 'Berat badan wajib berupa string desimal positif (maks. 4 desimal)');

export const RateDecimalSchema = z
  .string()
  .regex(RATE_DECIMAL_REGEX, 'Tarif/kurs wajib berupa string desimal positif (maks. 8 desimal)');

export const IdempotencyKeySchema = z
  .string()
  .trim()
  .min(8, 'Idempotency-Key minimal 8 karakter')
  .max(128, 'Idempotency-Key maksimal 128 karakter');
