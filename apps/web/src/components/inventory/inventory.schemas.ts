import { z } from 'zod';

const optionalCodeField = (minLen: number, maxLen: number, label: string) =>
  z
    .string()
    .trim()
    .max(maxLen, `${label} maksimal ${maxLen} karakter.`)
    .refine((v) => v === '' || v.length >= minLen, `${label} minimal ${minLen} karakter.`);

export const createProductSchema = z.object({
  sku: optionalCodeField(2, 60, 'SKU'),
  name: z.string().trim().min(2, 'Nama produk minimal 2 karakter.').max(160),
  kind: z.enum(['RETAIL', 'DRUG', 'CONSUMABLE', 'SERVICE']),
  category_id: z.string().trim().optional(),
  unit_of_measure_id: z.string().trim().optional(),
  tax_rate_id: z.string().trim().optional(),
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

export const updateProductSchema = z.object({
  sku: z.string().trim().min(2, 'SKU minimal 2 karakter.').max(64),
  name: z.string().trim().min(2, 'Nama produk minimal 2 karakter.').max(160),
  kind: z.enum(['RETAIL', 'DRUG', 'CONSUMABLE', 'SERVICE']),
  category_id: z.string().trim().optional(),
  description: z.string().trim().max(2000),
  image_url: z.string().trim().max(2048).optional(),
  track_batch: z.boolean(),
  track_expiry: z.boolean(),
  is_active: z.boolean(),
});

export type UpdateProductValues = z.infer<typeof updateProductSchema>;

export const stockAdjustmentSchema = z.object({
  warehouse_id: z.string().uuid('Pilih gudang.'),
  product_variant_id: z.string().uuid('Pilih varian produk.'),
  batch_id: z.string().trim(),
  movement_type: z.enum(['OPENING', 'ADJUSTMENT', 'WASTAGE', 'RETURN']),
  quantity_delta: z
    .string()
    .trim()
    .regex(/^-?\d+(\.\d{1,6})?$/, 'Gunakan angka desimal (positif/negatif).')
    .refine((v) => Number(v) !== 0, 'Selisih jumlah tidak boleh 0.'),
  reason: z.string().trim().min(3, 'Alasan penyesuaian wajib diisi (minimal 3 karakter).').max(500),
});

export type StockAdjustmentValues = z.infer<typeof stockAdjustmentSchema>;

export const correctStockMovementSchema = z.object({
  quantity_delta: z
    .string()
    .trim()
    .regex(/^-?\d+(\.\d{1,6})?$/, 'Gunakan angka desimal valid (positif/negatif).')
    .refine((v) => Number(v) !== 0, 'Selisih jumlah koreksi tidak boleh 0.'),
  reason: z.string().trim().min(3, 'Alasan koreksi wajib diisi (minimal 3 karakter).').max(500),
});

export type CorrectStockMovementValues = z.infer<typeof correctStockMovementSchema>;

export const createWarehouseSchema = z.object({
  code: optionalCodeField(2, 64, 'Kode gudang'),
  name: z.string().trim().min(2, 'Nama gudang minimal 2 karakter.').max(160),
  warehouse_type: z.enum(['GENERAL', 'PHARMACY', 'WARD_STOCK', 'CENTRAL'], {
    message: 'Pilih tipe gudang yang valid.',
  }),
  is_active: z.boolean(),
  blind_stock_opname: z.enum(['DEFAULT', 'ENABLED', 'DISABLED']),
});

export type CreateWarehouseValues = z.infer<typeof createWarehouseSchema>;

export const createWarehouseLocationSchema = z.object({
  code: optionalCodeField(1, 40, 'Kode rak'),
  name: z.string().trim().min(1, 'Nama lokasi rak wajib diisi.').max(120),
  is_active: z.boolean(),
});

export type CreateWarehouseLocationValues = z.infer<typeof createWarehouseLocationSchema>;

export const createSupplierSchema = z.object({
  code: optionalCodeField(2, 64, 'Kode pemasok'),
  name: z.string().trim().min(2, 'Nama pemasok minimal 2 karakter.').max(160),
  email: z
    .string()
    .trim()
    .refine((v) => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Format email tidak valid.'),
  phone: z.string().trim().max(40, 'Nomor telepon maksimal 40 karakter.'),
  address: z.string().trim().max(500, 'Alamat maksimal 500 karakter.'),
  tax_id: z.string().trim().max(64, 'NPWP maksimal 64 karakter.'),
  is_active: z.boolean(),
});

export type CreateSupplierValues = z.infer<typeof createSupplierSchema>;

export const createSupplierReturnSchema = z.object({
  warehouse_id: z.string().uuid('Pilih gudang asal cabang.'),
  supplier_id: z.string().uuid('Pilih pemasok.'),
  product_variant_id: z.string().uuid('Pilih produk / varian.'),
  quantity: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,6})?$/, 'Jumlah harus berupa angka positif.')
    .refine((v) => Number(v) > 0, 'Jumlah harus lebih dari 0.'),
  unit_cost: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,4})?$/, 'HPP harus berupa angka valid.'),
  reason: z.string().trim().min(3, 'Alasan retur minimal 3 karakter.').max(500),
});

export type CreateSupplierReturnValues = z.infer<typeof createSupplierReturnSchema>;
