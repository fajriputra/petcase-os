/**
 * Query SQL untuk validasi unik, cek relasi sebelum hapus, ubah/hapus master,
 * pembalik/koreksi mutasi stok append-only, dan ubah/hapus transfer stok.
 */

// ---------------------------------------------------------------------------
// 1. Warehouses
// ---------------------------------------------------------------------------
export const SELECT_BRANCH_BY_ID_SQL = `
  SELECT id
  FROM branches
  WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
  LIMIT 1
`;

export const EXISTS_WAREHOUSE_CODE_SQL = `
  SELECT 1 AS found
  FROM warehouses
  WHERE organization_id = $1 AND LOWER(BTRIM(code)) = LOWER($2)
    AND ($3::uuid IS NULL OR id <> $3::uuid)
  LIMIT 1
`;

export const EXISTS_WAREHOUSE_NAME_SQL = `
  SELECT 1 AS found
  FROM warehouses
  WHERE organization_id = $1 AND deleted_at IS NULL AND LOWER(BTRIM(name)) = LOWER($2)
    AND ($3::uuid IS NULL OR id <> $3::uuid)
  LIMIT 1
`;

export const SELECT_WAREHOUSE_BY_ID_FOR_UPDATE_SQL = `
  SELECT id, organization_id, branch_id, code, name, warehouse_type,
         blind_stock_opname, is_active, created_at
  FROM warehouses
  WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
  FOR UPDATE
`;

export function buildUpdateWarehouseSql(setClause: string): string {
  return `
    UPDATE warehouses
    SET ${setClause}
    WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
    RETURNING id, organization_id, branch_id, code, name, warehouse_type,
              blind_stock_opname, is_active, created_at
  `;
}

export const CHECK_WAREHOUSE_REFERENCES_SQL = `
  SELECT
    EXISTS(SELECT 1 FROM stock_balances WHERE organization_id = $1 AND warehouse_id = $2)
    OR EXISTS(SELECT 1 FROM stock_movements WHERE organization_id = $1 AND warehouse_id = $2)
    OR EXISTS(SELECT 1 FROM warehouse_locations WHERE organization_id = $1 AND warehouse_id = $2)
    OR EXISTS(SELECT 1 FROM stock_counts WHERE organization_id = $1 AND warehouse_id = $2)
    OR EXISTS(SELECT 1 FROM stock_transfers WHERE organization_id = $1 AND (source_warehouse_id = $2 OR destination_warehouse_id = $2))
    OR EXISTS(SELECT 1 FROM goods_receipts WHERE organization_id = $1 AND warehouse_id = $2)
    OR EXISTS(SELECT 1 FROM supplier_returns WHERE organization_id = $1 AND warehouse_id = $2)
    OR EXISTS(SELECT 1 FROM dispensings WHERE organization_id = $1 AND warehouse_id = $2)
    OR EXISTS(SELECT 1 FROM product_batches WHERE organization_id = $1 AND warehouse_id = $2)
    OR EXISTS(SELECT 1 FROM medication_administrations WHERE organization_id = $1 AND source_warehouse_id = $2)
    OR EXISTS(SELECT 1 FROM stock_reservations WHERE organization_id = $1 AND warehouse_id = $2)
    OR EXISTS(SELECT 1 FROM controlled_medicine_logs WHERE organization_id = $1 AND warehouse_id = $2)
    OR EXISTS(SELECT 1 FROM surgery_material_usages WHERE organization_id = $1 AND warehouse_id = $2)
    OR EXISTS(SELECT 1 FROM inventory_cost_layers WHERE organization_id = $1 AND warehouse_id = $2)
    AS is_referenced
`;

export const DELETE_WAREHOUSE_SQL = `
  DELETE FROM warehouses
  WHERE id = $1 AND organization_id = $2
`;

// ---------------------------------------------------------------------------
// 2. Warehouse Locations
// ---------------------------------------------------------------------------
export const EXISTS_WAREHOUSE_LOCATION_CODE_SQL = `
  SELECT 1 AS found
  FROM warehouse_locations
  WHERE organization_id = $1 AND warehouse_id = $2 AND LOWER(BTRIM(code)) = LOWER($3)
    AND ($4::uuid IS NULL OR id <> $4::uuid)
  LIMIT 1
`;

export const EXISTS_WAREHOUSE_LOCATION_NAME_SQL = `
  SELECT 1 AS found
  FROM warehouse_locations
  WHERE organization_id = $1 AND warehouse_id = $2 AND deleted_at IS NULL
    AND LOWER(BTRIM(name)) = LOWER($3)
    AND ($4::uuid IS NULL OR id <> $4::uuid)
  LIMIT 1
`;

export const SELECT_WAREHOUSE_LOCATION_FOR_UPDATE_SQL = `
  SELECT id, warehouse_id, code, name, is_active, created_at
  FROM warehouse_locations
  WHERE id = $1 AND warehouse_id = $2 AND organization_id = $3 AND deleted_at IS NULL
  FOR UPDATE
`;

export function buildUpdateWarehouseLocationSql(setClause: string): string {
  return `
    UPDATE warehouse_locations
    SET ${setClause}
    WHERE id = $1 AND warehouse_id = $2 AND organization_id = $3 AND deleted_at IS NULL
    RETURNING id, warehouse_id, code, name, is_active, created_at
  `;
}

export const DELETE_WAREHOUSE_LOCATION_SQL = `
  DELETE FROM warehouse_locations
  WHERE id = $1 AND warehouse_id = $2 AND organization_id = $3
`;

// ---------------------------------------------------------------------------
// 3. Products & Variants
// ---------------------------------------------------------------------------
export const EXISTS_PRODUCT_SKU_SQL = `
  SELECT 1 AS found
  FROM products
  WHERE organization_id = $1 AND LOWER(BTRIM(sku)) = LOWER($2)
    AND ($3::uuid IS NULL OR id <> $3::uuid)
  LIMIT 1
`;

export const EXISTS_VARIANT_SKU_SQL = `
  SELECT 1 AS found
  FROM product_variants
  WHERE organization_id = $1 AND LOWER(BTRIM(sku)) = LOWER($2)
    AND ($3::uuid IS NULL OR id <> $3::uuid)
  LIMIT 1
`;

export const EXISTS_VARIANT_BARCODE_SQL = `
  SELECT 1 AS found
  FROM product_variants
  WHERE organization_id = $1 AND deleted_at IS NULL
    AND barcode IS NOT NULL AND LOWER(BTRIM(barcode)) = LOWER($2)
    AND ($3::uuid IS NULL OR id <> $3::uuid)
  LIMIT 1
`;

export const SELECT_PRODUCT_HEADER_SQL = `
  SELECT id, sku, name, kind, is_active
  FROM products
  WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
  LIMIT 1
`;

export const SELECT_PRODUCT_VARIANT_IDS_SQL = `
  SELECT id FROM product_variants WHERE organization_id = $1 AND product_id = $2
`;

export const SELECT_VARIANT_FOR_DELETE_SQL = `
  SELECT id, product_id, sku, name
  FROM product_variants
  WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
  LIMIT 1
`;

export const COUNT_PRODUCT_VARIANTS_SQL = `
  SELECT COUNT(*)::int AS total
  FROM product_variants
  WHERE organization_id = $1 AND product_id = $2 AND deleted_at IS NULL
`;

export const CHECK_PRODUCT_LEVEL_REFERENCES_SQL = `
  SELECT
    EXISTS(SELECT 1 FROM drug_profiles WHERE organization_id = $1 AND product_id = $2)
    OR EXISTS(SELECT 1 FROM prescription_items WHERE organization_id = $1 AND product_id = $2)
    AS is_referenced
`;

export const CHECK_VARIANTS_REFERENCES_SQL = `
  SELECT
    EXISTS(SELECT 1 FROM stock_balances WHERE organization_id = $1 AND product_variant_id = ANY($2::uuid[]))
    OR EXISTS(SELECT 1 FROM stock_movements WHERE organization_id = $1 AND product_variant_id = ANY($2::uuid[]))
    OR EXISTS(SELECT 1 FROM sale_lines WHERE organization_id = $1 AND product_variant_id = ANY($2::uuid[]))
    OR EXISTS(SELECT 1 FROM purchase_order_lines WHERE organization_id = $1 AND product_variant_id = ANY($2::uuid[]))
    OR EXISTS(SELECT 1 FROM goods_receipt_lines WHERE organization_id = $1 AND product_variant_id = ANY($2::uuid[]))
    OR EXISTS(SELECT 1 FROM prescription_items WHERE organization_id = $1 AND product_variant_id = ANY($2::uuid[]))
    OR EXISTS(SELECT 1 FROM dispensing_items WHERE organization_id = $1 AND product_variant_id = ANY($2::uuid[]))
    OR EXISTS(SELECT 1 FROM drug_profiles dp JOIN product_variants pv ON pv.product_id = dp.product_id AND pv.organization_id = dp.organization_id WHERE dp.organization_id = $1 AND pv.id = ANY($2::uuid[]))
    OR EXISTS(SELECT 1 FROM medication_administrations WHERE organization_id = $1 AND product_variant_id = ANY($2::uuid[]))
    OR EXISTS(SELECT 1 FROM stock_transfer_lines WHERE organization_id = $1 AND product_variant_id = ANY($2::uuid[]))
    OR EXISTS(SELECT 1 FROM supplier_return_lines WHERE organization_id = $1 AND product_variant_id = ANY($2::uuid[]))
    OR EXISTS(SELECT 1 FROM stock_count_lines WHERE organization_id = $1 AND product_variant_id = ANY($2::uuid[]))
    OR EXISTS(SELECT 1 FROM product_batches WHERE organization_id = $1 AND product_variant_id = ANY($2::uuid[]))
    OR EXISTS(SELECT 1 FROM surgery_material_usages WHERE organization_id = $1 AND product_variant_id = ANY($2::uuid[]))
    OR EXISTS(SELECT 1 FROM vaccination_records WHERE organization_id = $1 AND product_variant_id = ANY($2::uuid[]))
    OR EXISTS(SELECT 1 FROM stock_reservations WHERE organization_id = $1 AND product_variant_id = ANY($2::uuid[]))
    OR EXISTS(SELECT 1 FROM storefront_order_items WHERE organization_id = $1 AND product_variant_id = ANY($2::uuid[]))
    OR EXISTS(SELECT 1 FROM controlled_medicine_logs WHERE organization_id = $1 AND product_variant_id = ANY($2::uuid[]))
    OR EXISTS(SELECT 1 FROM medication_recalls WHERE organization_id = $1 AND product_variant_id = ANY($2::uuid[]))
    OR EXISTS(SELECT 1 FROM inventory_cost_layers WHERE organization_id = $1 AND product_variant_id = ANY($2::uuid[]))
    AS is_referenced
`;

export const DELETE_PRODUCT_VARIANTS_BY_PRODUCT_SQL = `
  DELETE FROM product_variants
  WHERE organization_id = $1 AND product_id = $2
`;

export const DELETE_PRODUCT_SQL = `
  DELETE FROM products
  WHERE id = $1 AND organization_id = $2
`;

export const DELETE_PRODUCT_VARIANT_SQL = `
  DELETE FROM product_variants
  WHERE id = $1 AND organization_id = $2
`;

// ---------------------------------------------------------------------------
// 4. Stock Adjustment Validations, Reversal & Atomic Correction
// ---------------------------------------------------------------------------
export const SELECT_VARIANT_TRACKING_INFO_SQL = `
  SELECT pv.id AS variant_id, pv.name AS variant_name,
         p.id AS product_id, p.name AS product_name,
         p.track_batch, p.track_expiry
  FROM product_variants pv
  JOIN products p ON p.id = pv.product_id AND p.organization_id = pv.organization_id
  WHERE pv.id = $1 AND pv.organization_id = $2
    AND pv.deleted_at IS NULL AND p.deleted_at IS NULL
  LIMIT 1
`;

export const EXISTS_UNREVERSED_OPENING_MOVEMENT_SQL = `
  SELECT sm.id
  FROM stock_movements sm
  WHERE sm.organization_id = $1
    AND sm.warehouse_id = $2
    AND sm.product_variant_id = $3
    AND sm.batch_id IS NOT DISTINCT FROM $4
    AND sm.movement_type = 'OPENING'::"StockMovementType"
    AND NOT EXISTS (
      SELECT 1
      FROM stock_movements rev
      WHERE rev.organization_id = sm.organization_id
        AND rev.reference_type = 'MOVEMENT_REVERSAL'
        AND rev.reference_id = sm.id
    )
  LIMIT 1
`;

export const SELECT_AVAILABLE_STOCK_EXACT_SQL = `
  SELECT
    COALESCE(SUM(quantity_on_hand - quantity_reserved), 0)::numeric(20,6)::text AS available_qty,
    COALESCE(SUM(quantity_on_hand), 0)::numeric(20,6)::text AS on_hand_qty,
    COALESCE(SUM(quantity_reserved), 0)::numeric(20,6)::text AS reserved_qty
  FROM stock_balances
  WHERE organization_id = $1
    AND warehouse_id = $2
    AND product_variant_id = $3
    AND batch_id IS NOT DISTINCT FROM $4
`;

export const SELECT_AVAILABLE_STOCK_ALL_BATCHES_SQL = `
  SELECT
    COALESCE(SUM(quantity_on_hand - quantity_reserved), 0)::numeric(20,6)::text AS available_qty
  FROM stock_balances
  WHERE organization_id = $1
    AND warehouse_id = $2
    AND product_variant_id = $3
`;

export const COMPARE_NUMERIC_EXACT_SQL = `
  SELECT
    ($1::numeric(20,6) < $2::numeric(20,6)) AS is_less,
    ($1::numeric(20,6) + $2::numeric(20,6))::numeric(20,6)::text AS sum_val,
    (($1::numeric(20,6) + $2::numeric(20,6)) < 0) AS sum_negative
`;

export const SELECT_STOCK_MOVEMENT_BY_ID_SQL = `
  SELECT id, branch_id, warehouse_id, product_variant_id, batch_id,
         movement_type::text AS movement_type,
         quantity_delta::text AS quantity_delta,
         (-quantity_delta)::numeric(20,6)::text AS negated_delta,
         unit_cost::text AS unit_cost,
         reference_type, reference_id, reason
  FROM stock_movements
  WHERE id = $1 AND organization_id = $2
  LIMIT 1
`;

export const EXISTS_MOVEMENT_REVERSAL_SQL = `
  SELECT 1 AS found
  FROM stock_movements
  WHERE organization_id = $1
    AND reference_type = 'MOVEMENT_REVERSAL'
    AND reference_id = $2
  LIMIT 1
`;

export const ACQUIRE_MOVEMENT_ADVISORY_LOCK_SQL = `
  SELECT pg_advisory_xact_lock(hashtext($1))
`;

// ---------------------------------------------------------------------------
// 5. Stock Transfers Edit & Delete
// ---------------------------------------------------------------------------
export const SELECT_ACTIVE_WAREHOUSE_IN_ORG_SQL = `
  SELECT id, name, branch_id, is_active
  FROM warehouses
  WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
  LIMIT 1
`;

export const LOCK_STOCK_TRANSFER_FOR_EDIT_SQL = `
  SELECT id, transfer_number, source_warehouse_id, destination_warehouse_id, status::text AS status, notes, version
  FROM stock_transfers
  WHERE id = $1 AND organization_id = $2
  FOR UPDATE
`;

export const DELETE_STOCK_TRANSFER_LINES_SQL = `
  DELETE FROM stock_transfer_lines
  WHERE organization_id = $1 AND stock_transfer_id = $2
`;

export const UPDATE_STOCK_TRANSFER_HEADER_SQL = `
  UPDATE stock_transfers
  SET source_warehouse_id = $3,
      destination_warehouse_id = $4,
      notes = $5,
      version = version + 1,
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const DELETE_STOCK_TRANSFER_SQL = `
  DELETE FROM stock_transfers
  WHERE id = $1 AND organization_id = $2
`;
