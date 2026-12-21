-- =============================================================================
-- M06: Indeks Pencarian Trigram GIN (ADR-0012)
-- Bergantung pada M00 (ekstensi pg_trgm) & M01
-- =============================================================================

CREATE INDEX "idx_customers_full_name_trgm"
  ON "customers" USING gin ("full_name" gin_trgm_ops);

CREATE INDEX "idx_pets_name_trgm"
  ON "pets" USING gin ("name" gin_trgm_ops);

CREATE INDEX "idx_products_name_trgm"
  ON "products" USING gin ("name" gin_trgm_ops);
