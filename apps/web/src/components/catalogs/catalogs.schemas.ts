import { z } from 'zod';

const CODE_REGEX = /^[A-Z0-9_-]+$/;
const DIAGNOSIS_CODE_REGEX = /^[A-Z0-9._-]+$/;
const DECIMAL_REGEX = /^\d+(\.\d{1,4})?$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MAX_PRICE = 999_999_999_999;

function isValidCalendarDate(iso: string): boolean {
  if (!ISO_DATE_REGEX.test(iso)) return false;
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function optionalCode(minLen: number, maxLen: number, regex = CODE_REGEX, invalidMsg?: string) {
  return z
    .string()
    .trim()
    .default('')
    .refine(
      (v) => v === '' || (v.length >= minLen && v.length <= maxLen && regex.test(v)),
      invalidMsg ??
        `Kode minimal ${minLen} karakter (huruf kapital, angka, tanda hubung, atau garis bawah).`,
    );
}

const decimalPriceField = z
  .string()
  .trim()
  .regex(DECIMAL_REGEX, 'Harga harus angka desimal valid (mis. 150000 atau 150000.00).')
  .refine((v) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 && n <= MAX_PRICE;
  }, 'Harga harus antara 0 hingga 999.999.999.999.');

export const serviceCreateSchema = z.object({
  code: optionalCode(2, 64),
  name: z
    .string()
    .trim()
    .min(2, 'Nama layanan minimal 2 karakter.')
    .max(150, 'Nama maksimal 150 karakter.'),
  category: z.enum([
    'CONSULTATION',
    'VACCINATION',
    'GROOMING',
    'SURGERY',
    'DIAGNOSTIC',
    'BOARDING',
    'OTHER',
  ]),
  durationMinutes: z.coerce
    .number()
    .int('Durasi harus bilangan bulat.')
    .min(5, 'Minimal 5 menit.')
    .max(1440, 'Maksimal 1440 menit.'),
  defaultPrice: decimalPriceField,
  taxRateId: z.string().default(''),
  isActive: z.boolean().default(true),
});
export type ServiceCreateValues = z.input<typeof serviceCreateSchema>;

export const uomCreateSchema = z.object({
  code: optionalCode(1, 32),
  name: z
    .string()
    .trim()
    .min(2, 'Nama satuan minimal 2 karakter.')
    .max(100, 'Nama maksimal 100 karakter.'),
  isFractional: z.boolean().default(false),
});

export const categoryCreateSchema = z.object({
  code: optionalCode(2, 64),
  name: z
    .string()
    .trim()
    .min(2, 'Nama kategori minimal 2 karakter.')
    .max(150, 'Nama maksimal 150 karakter.'),
  parentId: z.string().default(''),
  isActive: z.boolean().default(true),
});

export const taxRateCreateSchema = z
  .object({
    code: optionalCode(2, 64),
    name: z
      .string()
      .trim()
      .min(2, 'Nama pajak minimal 2 karakter.')
      .max(150, 'Nama maksimal 150 karakter.'),
    countryCode: z.string().trim().max(8, 'Kode negara maksimal 8 karakter.').default('ID'),
    ratePercent: z
      .string()
      .trim()
      .regex(DECIMAL_REGEX, 'Tarif persen harus angka desimal valid (mis. 11 atau 11.00).')
      .refine((v) => {
        const n = Number(v);
        return Number.isFinite(n) && n >= 0 && n <= 100;
      }, 'Persentase tarif pajak wajib berada di antara 0% hingga 100%.'),
    effectiveFrom: z
      .string()
      .refine(isValidCalendarDate, 'Pilih tanggal kalender berlaku yang valid.'),
    effectiveUntil: z
      .string()
      .trim()
      .refine((v) => v === '' || isValidCalendarDate(v), 'Pilih tanggal kalender berakhir valid.')
      .default(''),
    isInclusive: z.boolean().default(false),
    isActive: z.boolean().default(true),
  })
  .refine((v) => !v.effectiveUntil || v.effectiveUntil >= v.effectiveFrom, {
    message: 'Tanggal berakhir harus lebih besar atau sama dengan tanggal berlaku.',
    path: ['effectiveUntil'],
  });

export const resourceCreateSchema = z.object({
  type: z.enum(['STAFF', 'EXAM_ROOM', 'OPERATING_ROOM', 'GROOMING_STATION', 'EQUIPMENT']),
  code: optionalCode(2, 64),
  name: z
    .string()
    .trim()
    .min(2, 'Nama sumber daya minimal 2 karakter.')
    .max(150, 'Nama maksimal 150 karakter.'),
  staffUserId: z.string().default(''),
  isActive: z.boolean().default(true),
});

export const diagnosisCreateSchema = z.object({
  codeSystem: z.string().trim().max(32, 'Sistem kode maksimal 32 karakter.').default('LOCAL'),
  code: optionalCode(
    2,
    64,
    DIAGNOSIS_CODE_REGEX,
    'Kode diagnosis minimal 2 karakter (huruf kapital, angka, titik, garis bawah, atau tanda hubung).',
  ),
  displayName: z.string().trim().min(2, 'Nama diagnosis minimal 2 karakter.').max(200),
  isActive: z.boolean().default(true),
});

export const observationTypeCreateSchema = z.object({
  code: optionalCode(2, 64),
  displayName: z.string().trim().min(2, 'Nama tipe observasi minimal 2 karakter.').max(150),
  defaultUnit: z.string().trim().max(32, 'Satuan maksimal 32 karakter.').default(''),
  valueKind: z.enum(['NUMERIC', 'TEXT', 'BOOLEAN']).default('NUMERIC'),
  isActive: z.boolean().default(true),
});

export const procedureCreateSchema = z.object({
  code: optionalCode(2, 64),
  name: z.string().trim().min(2, 'Nama prosedur minimal 2 karakter.').max(150),
  category: z.string().trim().max(64).default(''),
  defaultPrice: decimalPriceField,
  isActive: z.boolean().default(true),
});
