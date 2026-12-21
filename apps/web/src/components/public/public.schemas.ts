import { z } from 'zod';

export const publicBookingSchema = z.object({
  service_name: z.string().trim().min(2, 'Pilih atau isi nama layanan.'),
  customer_name: z.string().trim().min(2, 'Nama pemilik minimal 2 karakter.'),
  customer_phone: z.string().trim().min(8, 'Nomor telepon/WhatsApp wajib diisi.'),
  customer_email: z.string().trim().email('Format email tidak valid.').or(z.literal('')),
  pet_name: z.string().trim().min(1, 'Nama hewan wajib diisi.'),
  species_label: z.string().trim().min(2, 'Jenis hewan wajib diisi.'),
  requested_start_at: z.string().trim().min(1, 'Pilih tanggal & jam kunjungan.'),
  notes: z.string().trim().max(500).optional().default(''),
});

export type PublicBookingValues = z.infer<typeof publicBookingSchema>;

export const publicCheckoutSchema = z
  .object({
    customer_name: z.string().trim().min(2, 'Nama penerima minimal 2 karakter.'),
    customer_phone: z.string().trim().min(8, 'Nomor WhatsApp penerima wajib diisi.'),
    customer_email: z.string().trim().email('Format email tidak valid.').or(z.literal('')),
    delivery_method: z.enum(['PICKUP', 'BRANCH_COURIER', 'THIRD_PARTY_COURIER']),
    courier_provider: z.enum([
      'SELF_PICKUP',
      'BRANCH_DRIVER',
      'GOSEND',
      'GRABEXPRESS',
      'JNE',
      'JNT',
      'SICEPAT',
    ]),
    payment_method: z
      .enum(['QRIS_DYNAMIC', 'QRIS_STATIC', 'PAY_ON_DELIVERY'])
      .default('QRIS_DYNAMIC'),
    shipping_address: z.string().trim().max(500).optional().default(''),
    notes: z.string().trim().max(500).optional().default(''),
  })
  .superRefine((val, ctx) => {
    if (val.delivery_method !== 'PICKUP' && val.shipping_address.trim().length < 8) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['shipping_address'],
        message: 'Alamat pengiriman lengkap wajib diisi untuk layanan kurir.',
      });
    }
  });

export type PublicCheckoutValues = z.infer<typeof publicCheckoutSchema>;

export const publicReviewSchema = z.object({
  customer_name: z.string().trim().min(2, 'Nama Anda minimal 2 karakter.'),
  rating: z.string().regex(/^[1-5]$/, 'Pilih rating 1 sampai 5 bintang.'),
  comment: z.string().trim().max(800).optional().default(''),
});

export type PublicReviewValues = z.infer<typeof publicReviewSchema>;

export const emailOtpRequestSchema = z.object({
  email: z.string().trim().email('Masukkan alamat email yang valid.'),
});

export const emailOtpVerifySchema = z.object({
  email: z.string().trim().email('Masukkan alamat email yang valid.'),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Kode OTP harus 6 digit angka.'),
});

export const accountDeletionSchema = z.object({
  reason: z.string().trim().min(5, 'Tuliskan alasan singkat minimal 5 karakter.').max(600),
});
