import { z } from 'zod';

export const createProductSchema = z.object({
  sku: z.string().trim().min(2, 'SKU minimal 2 karakter.').max(64),
  name: z.string().trim().min(2, 'Nama produk minimal 2 karakter.').max(160),
  kind: z.enum(['RETAIL', 'DRUG', 'CONSUMABLE']),
  base_unit: z.string().trim().min(1, 'Satuan dasar wajib diisi.').max(24),
  sell_price: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,4})?$/, 'Harga jual harus angka desimal valid.'),
  image_url: z.string().trim().max(2048).optional(),
  track_batch: z.boolean(),
  track_expiry: z.boolean(),
});

export type CreateProductValues = z.infer<typeof createProductSchema>;

export const stockAdjustmentSchema = z.object({
  warehouse_id: z.string().uuid('Pilih gudang.'),
  product_variant_id: z.string().uuid('Pilih varian produk.'),
  movement_type: z.enum(['OPENING', 'ADJUSTMENT', 'WASTAGE', 'RETURN']),
  quantity_delta: z
    .string()
    .trim()
    .regex(/^-?\d+(\.\d{1,6})?$/, 'Gunakan angka desimal (positif/negatif).')
    .refine((v) => Number(v) !== 0, 'Delta tidak boleh 0.'),
  reason: z.string().trim().min(3, 'Alasan penyesuaian wajib diisi.').max(500),
});

export type StockAdjustmentValues = z.infer<typeof stockAdjustmentSchema>;
