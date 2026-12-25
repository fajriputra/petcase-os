-- =============================================================================
-- M13: Foto Produk Katalog (`products.image_url`)
-- Mendukung tampilan gambar produk pada Etalase Toko Publik, Belanja Global,
-- Kasir POS, dan Katalog Inventaris.
-- =============================================================================

ALTER TABLE "products"
  ADD COLUMN IF NOT EXISTS "image_url" TEXT;
