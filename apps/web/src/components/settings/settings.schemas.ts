import { z } from 'zod';

export const branchCreateDrawerSchema = z.object({
  code: z
    .string()
    .trim()
    .refine((val) => val === '' || val.length >= 2, 'Kode cabang minimal 2 karakter.')
    .refine((val) => val === '' || val.length <= 32, 'Kode cabang maksimal 32 karakter.')
    .refine(
      (val) => val === '' || /^[A-Z0-9_-]+$/.test(val),
      'Kode hanya boleh huruf kapital, angka, tanda hubung, atau garis bawah.',
    ),
  name: z
    .string()
    .trim()
    .min(2, 'Nama cabang minimal 2 karakter.')
    .max(150, 'Nama cabang maksimal 150 karakter.'),
  is24Hours: z.boolean(),
  isEmergencyReady: z.boolean(),
  isPrimary: z.boolean().optional(),
});

export type BranchCreateDrawerValues = z.infer<typeof branchCreateDrawerSchema>;
