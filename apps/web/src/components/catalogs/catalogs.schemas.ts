import { z } from 'zod';

const CODE_REGEX = /^[A-Z0-9_-]+$/;
const DECIMAL_REGEX = /^\d+(\.\d{1,4})?$/;

export const serviceCreateSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'Kode layanan minimal 2 karakter.')
    .max(64, 'Kode maksimal 64 karakter.')
    .regex(CODE_REGEX, 'Gunakan huruf kapital, angka, tanda hubung, atau garis bawah.'),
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
  defaultPrice: z
    .string()
    .trim()
    .regex(DECIMAL_REGEX, 'Harga harus angka desimal valid (mis. 150000 atau 150000.00).'),
});
export type ServiceCreateValues = z.input<typeof serviceCreateSchema>;

export const uomCreateSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, 'Kode satuan wajib diisi.')
    .max(32, 'Kode maksimal 32 karakter.')
    .regex(CODE_REGEX, 'Gunakan huruf kapital, angka, tanda hubung, atau garis bawah.'),
  name: z
    .string()
    .trim()
    .min(2, 'Nama satuan minimal 2 karakter.')
    .max(100, 'Nama maksimal 100 karakter.'),
  isFractional: z.boolean(),
});

export const categoryCreateSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'Kode kategori minimal 2 karakter.')
    .max(64, 'Kode maksimal 64 karakter.')
    .regex(CODE_REGEX, 'Gunakan huruf kapital, angka, tanda hubung, atau garis bawah.'),
  name: z
    .string()
    .trim()
    .min(2, 'Nama kategori minimal 2 karakter.')
    .max(150, 'Nama maksimal 150 karakter.'),
});

export const taxRateCreateSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'Kode pajak minimal 2 karakter.')
    .max(64, 'Kode maksimal 64 karakter.')
    .regex(CODE_REGEX, 'Gunakan huruf kapital, angka, tanda hubung, atau garis bawah.'),
  name: z
    .string()
    .trim()
    .min(2, 'Nama pajak minimal 2 karakter.')
    .max(150, 'Nama maksimal 150 karakter.'),
  ratePercent: z
    .string()
    .trim()
    .regex(DECIMAL_REGEX, 'Tarif persen harus angka desimal valid (mis. 11 atau 11.00).'),
  effectiveFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pilih tanggal berlaku valid.'),
  isInclusive: z.boolean(),
});

export const resourceCreateSchema = z.object({
  type: z.enum(['STAFF', 'EXAM_ROOM', 'OPERATING_ROOM', 'GROOMING_STATION', 'EQUIPMENT']),
  code: z
    .string()
    .trim()
    .min(2, 'Kode sumber daya minimal 2 karakter.')
    .max(64, 'Kode maksimal 64 karakter.')
    .regex(CODE_REGEX, 'Gunakan huruf kapital, angka, tanda hubung, atau garis bawah.'),
  name: z
    .string()
    .trim()
    .min(2, 'Nama sumber daya minimal 2 karakter.')
    .max(150, 'Nama maksimal 150 karakter.'),
});

export const diagnosisCreateSchema = z.object({
  codeSystem: z.string().trim().max(32, 'Sistem kode maksimal 32 karakter.'),
  code: z.string().trim().min(2, 'Kode diagnosis minimal 2 karakter.').max(64),
  displayName: z.string().trim().min(2, 'Nama diagnosis minimal 2 karakter.').max(200),
});

export const procedureCreateSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'Kode prosedur minimal 2 karakter.')
    .max(64)
    .regex(CODE_REGEX, 'Gunakan huruf kapital, angka, tanda hubung, atau garis bawah.'),
  name: z.string().trim().min(2, 'Nama prosedur minimal 2 karakter.').max(150),
  category: z.string().trim().max(64),
  defaultPrice: z.string().trim().regex(DECIMAL_REGEX, 'Harga harus angka desimal valid.'),
});
