import { z } from 'zod';

export const customerFormSchema = z.object({
  full_name: z.string().trim().min(2, 'Nama lengkap minimal 2 karakter.').max(160),
  email: z.string().trim().email('Format email tidak valid.').or(z.literal('')).optional(),
  phone: z.string().trim().max(40, 'Nomor telepon maksimal 40 karakter.').optional(),
  notes: z.string().trim().max(2000).optional(),
  address_line1: z.string().trim().max(255).optional(),
  address_city: z.string().trim().max(100).optional(),
});

export type CustomerFormValues = z.infer<typeof customerFormSchema>;

export const pseudonymizeCustomerSchema = z.object({
  reason: z.string().trim().min(4, 'Alasan pseudonimisasi minimal 4 karakter.').max(500),
});

export type PseudonymizeCustomerValues = z.infer<typeof pseudonymizeCustomerSchema>;
