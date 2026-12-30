/**
 * Query SQL CRUD tambahan untuk Pemasok, Purchase Order, dan Retur Pemasok (RTV).
 */

// ---------------------------------------------------------------------------
// 1. Suppliers
// ---------------------------------------------------------------------------
export const EXISTS_SUPPLIER_CODE_SQL = `
  SELECT 1 AS found
  FROM suppliers
  WHERE organization_id = $1 AND LOWER(BTRIM(code)) = LOWER($2)
    AND ($3::uuid IS NULL OR id <> $3::uuid)
  LIMIT 1
`;

export const EXISTS_SUPPLIER_NAME_SQL = `
  SELECT 1 AS found
  FROM suppliers
  WHERE organization_id = $1 AND deleted_at IS NULL AND LOWER(BTRIM(name)) = LOWER($2)
    AND ($3::uuid IS NULL OR id <> $3::uuid)
  LIMIT 1
`;

export const SELECT_SUPPLIER_FOR_UPDATE_SQL = `
  SELECT id, organization_id, code, name, email, phone, address, tax_id, is_active, created_at
  FROM suppliers
  WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
  FOR UPDATE
`;

export function buildUpdateSupplierSql(setClause: string): string {
  return `
    UPDATE suppliers
    SET ${setClause}
    WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
    RETURNING id, organization_id, code, name, email, phone, address, tax_id, is_active, created_at
  `;
}

export const CHECK_SUPPLIER_REFERENCES_SQL = `
  SELECT
    EXISTS(SELECT 1 FROM purchase_orders WHERE organization_id = $1 AND supplier_id = $2)
    OR EXISTS(SELECT 1 FROM goods_receipts WHERE organization_id = $1 AND supplier_id = $2)
    OR EXISTS(SELECT 1 FROM supplier_returns WHERE organization_id = $1 AND supplier_id = $2)
    AS is_referenced
`;

export const DELETE_SUPPLIER_SQL = `
  DELETE FROM suppliers
  WHERE id = $1 AND organization_id = $2
`;

// ---------------------------------------------------------------------------
// 2. Purchase Orders Edit & Delete
// ---------------------------------------------------------------------------
export const LOCK_PO_FOR_EDIT_SQL = `
  SELECT id, branch_id, supplier_id, po_number, status::text AS status, expected_at, notes, version
  FROM purchase_orders
  WHERE id = $1 AND organization_id = $2
  FOR UPDATE
`;

export const CHECK_PO_REFERENCES_SQL = `
  SELECT
    EXISTS(SELECT 1 FROM goods_receipts WHERE organization_id = $1 AND purchase_order_id = $2)
    OR EXISTS(SELECT 1 FROM supplier_returns WHERE organization_id = $1 AND purchase_order_id = $2)
    AS is_referenced
`;

export const DELETE_PO_LINES_SQL = `
  DELETE FROM purchase_order_lines
  WHERE organization_id = $1 AND purchase_order_id = $2
`;

export const UPDATE_PO_HEADER_SQL = `
  UPDATE purchase_orders
  SET supplier_id = $3,
      expected_at = $4::date,
      notes = $5,
      version = version + 1,
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const DELETE_PO_SQL = `
  DELETE FROM purchase_orders
  WHERE id = $1 AND organization_id = $2
`;

// ---------------------------------------------------------------------------
// 3. Supplier Returns Edit, Delete & Stock Check
// ---------------------------------------------------------------------------
export const LOCK_SUPPLIER_RETURN_FOR_EDIT_SQL = `
  SELECT id, branch_id, warehouse_id, supplier_id, purchase_order_id,
         return_number, status::text AS status, reason
  FROM supplier_returns
  WHERE id = $1 AND organization_id = $2
  FOR UPDATE
`;

export const DELETE_SUPPLIER_RETURN_LINES_SQL = `
  DELETE FROM supplier_return_lines
  WHERE organization_id = $1 AND supplier_return_id = $2
`;

export const UPDATE_SUPPLIER_RETURN_HEADER_SQL = `
  UPDATE supplier_returns
  SET warehouse_id = $3,
      supplier_id = $4,
      purchase_order_id = $5,
      reason = $6,
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const DELETE_SUPPLIER_RETURN_SQL = `
  DELETE FROM supplier_returns
  WHERE id = $1 AND organization_id = $2
`;

export const SELECT_PO_FOR_RTV_SQL = `
  SELECT id, branch_id, supplier_id
  FROM purchase_orders
  WHERE id = $1 AND organization_id = $2
  LIMIT 1
`;

export const SELECT_VARIANT_LABEL_SQL = `
  SELECT pv.id, pv.name AS variant_name, p.name AS product_name
  FROM product_variants pv
  JOIN products p ON p.id = pv.product_id AND p.organization_id = pv.organization_id
  WHERE pv.id = $1 AND pv.organization_id = $2 AND pv.deleted_at IS NULL AND p.deleted_at IS NULL
  LIMIT 1
`;

export const SELECT_RTV_AVAILABLE_STOCK_SQL = `
  SELECT
    COALESCE(SUM(quantity_on_hand - quantity_reserved), 0)::numeric(20,6)::text AS available_qty
  FROM stock_balances
  WHERE organization_id = $1
    AND warehouse_id = $2
    AND product_variant_id = $3
    AND batch_id IS NOT DISTINCT FROM $4
`;

export const SELECT_RTV_AVAILABLE_STOCK_ALL_BATCHES_SQL = `
  SELECT
    COALESCE(SUM(quantity_on_hand - quantity_reserved), 0)::numeric(20,6)::text AS available_qty
  FROM stock_balances
  WHERE organization_id = $1
    AND warehouse_id = $2
    AND product_variant_id = $3
`;

export const COMPARE_RTV_NUMERIC_SQL = `
  SELECT ($1::numeric(20,6) < $2::numeric(20,6)) AS is_less
`;
