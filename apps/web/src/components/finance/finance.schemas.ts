import { z } from 'zod';

export const openCashSessionSchema = z.object({
  opening_balance: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,4})?$/, 'Modal awal harus angka valid.'),
});

export type OpenCashSessionValues = z.infer<typeof openCashSessionSchema>;

export const createExpenseSchema = z.object({
  category: z.string().trim().min(2, 'Kategori minimal 2 karakter.').max(80),
  description: z.string().trim().min(2, 'Deskripsi wajib diisi.').max(500),
  amount: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,4})?$/, 'Nominal harus angka valid.'),
  vendor_name: z.string().trim().max(160).optional(),
});

export type CreateExpenseValues = z.infer<typeof createExpenseSchema>;

export const createVoucherSchema = z.object({
  code: z.string().trim().min(2, 'Kode voucher minimal 2 karakter.').max(64),
  name: z.string().trim().min(2, 'Nama promo wajib diisi.').max(160),
  branch_id: z.string().optional().default(''),
  discount_type: z.enum(['PERCENTAGE', 'FIXED_AMOUNT']),
  discount_value: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,4})?$/, 'Nilai diskon harus angka valid.'),
  min_order_amount: z
    .string()
    .trim()
    .regex(/^(\d+(\.\d{1,4})?)?$/, 'Belanja minimum harus angka valid.')
    .optional()
    .default(''),
  usage_limit_total: z
    .string()
    .trim()
    .regex(/^(\d+)?$/, 'Kuota total harus angka bulat.')
    .optional()
    .default(''),
  usage_limit_per_customer: z
    .string()
    .trim()
    .regex(/^(\d+)?$/, 'Kuota per pelanggan harus angka bulat.')
    .optional()
    .default(''),
  starts_at: z.string().min(1, 'Tanggal mulai wajib diisi.'),
  ends_at: z.string().min(1, 'Tanggal berakhir wajib diisi.'),
});

export type CreateVoucherValues = z.infer<typeof createVoucherSchema>;
