import { z } from 'zod';

export const storeProfileSchema = z.object({
  is_listed: z.boolean(),
  headline: z.string().trim().max(160, 'Maksimal 160 karakter.').optional().default(''),
  description: z.string().trim().max(1200, 'Maksimal 1200 karakter.').optional().default(''),
  accepts_online_booking: z.boolean(),
  accepts_ecommerce: z.boolean(),
  delivery_radius_km: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,2})?$/, 'Masukkan angka radius km yang valid.')
    .or(z.literal('')),
  base_shipping_fee: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,4})?$/, 'Masukkan nominal ongkir dasar yang valid.')
    .or(z.literal('')),
});

export type StoreProfileValues = z.infer<typeof storeProfileSchema>;
