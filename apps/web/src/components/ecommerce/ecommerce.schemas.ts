import { z } from 'zod';

const optionalHttpUrl = z
  .string()
  .trim()
  .refine(
    (v) => v === '' || /^https?:\/\/.+/i.test(v),
    'URL harus diawali dengan https:// atau http://.',
  )
  .default('');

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
  video_url: optionalHttpUrl,
  instagram_handle: z.string().trim().max(100, 'Maksimal 100 karakter.').optional().default(''),
  tiktok_handle: z.string().trim().max(100, 'Maksimal 100 karakter.').optional().default(''),
  website_url: optionalHttpUrl,
  is_featured: z.boolean().default(false),
  featured_tagline: z.string().trim().max(120, 'Maksimal 120 karakter.').optional().default(''),
  featured_until: z.string().trim().optional().default(''),
});

export type StoreProfileValues = z.infer<typeof storeProfileSchema>;
