export function buildListSuppliersSql(whereClause: string): string {
  return `
  SELECT id, organization_id, code, name, email, phone, address, tax_id, is_active, created_at
  FROM suppliers
  WHERE ${whereClause}
  ORDER BY name ASC
`;
}

export const CREATE_SUPPLIER_INSERT_SUPPLIERS_SQL = `
  INSERT INTO suppliers (
    id, organization_id, code, name, email, phone, address, tax_id,
    is_active, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, true, NOW(), NOW())
  RETURNING id, organization_id, code, name, email, phone, address, tax_id, is_active, created_at
`;

export const LIST_PURCHASE_ORDERS_SELECT_PURCHASE_ORDERS_SQL = `
  SELECT id FROM purchase_orders
  WHERE organization_id = $1 AND branch_id = $2
  ORDER BY created_at DESC LIMIT 50
`;

export const CREATE_PURCHASE_ORDER_SELECT_SUPPLIERS_SQL = `SELECT id FROM suppliers WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL LIMIT 1`;

export const CREATE_PURCHASE_ORDER_INSERT_PURCHASE_ORDERS_SQL = `
  INSERT INTO purchase_orders (
    id, organization_id, branch_id, supplier_id, po_number, status,
    currency_code, exchange_rate, subtotal, tax_total, total,
    expected_at, notes, created_by_user_id, version, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, 'DRAFT',
    $5, 1, 0, 0, 0,
    $6::date, $7, $8, 1, NOW(), NOW()
  )
  RETURNING id
`;

export const CREATE_PURCHASE_ORDER_INSERT_PURCHASE_ORDER_LINES_SQL = `
  INSERT INTO purchase_order_lines (
    id, organization_id, purchase_order_id, product_variant_id,
    quantity_ordered, quantity_received, unit_cost, tax_amount, line_total,
    created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3,
    $4::numeric(20,6), 0, $5::numeric(20,4), $6::numeric(20,4),
    (($4::numeric(20,6) * $5::numeric(20,4)) + $6::numeric(20,4))::numeric(20,4),
    NOW(), NOW()
  )
`;

export const CREATE_PURCHASE_ORDER_UPDATE_PURCHASE_ORDERS_SQL = `
  UPDATE purchase_orders
  SET subtotal = COALESCE((SELECT SUM((quantity_ordered * unit_cost)::numeric(20,4)) FROM purchase_order_lines WHERE organization_id = $1 AND purchase_order_id = $2), 0),
      tax_total = COALESCE((SELECT SUM(tax_amount) FROM purchase_order_lines WHERE organization_id = $1 AND purchase_order_id = $2), 0),
      total = COALESCE((SELECT SUM(line_total) FROM purchase_order_lines WHERE organization_id = $1 AND purchase_order_id = $2), 0),
      updated_at = NOW()
  WHERE id = $2 AND organization_id = $1
`;

export const APPROVE_PURCHASE_ORDER_SELECT_PURCHASE_ORDERS_SQL = `SELECT branch_id, status, version FROM purchase_orders WHERE id = $1 AND organization_id = $2 FOR UPDATE`;

export const APPROVE_PURCHASE_ORDER_UPDATE_PURCHASE_ORDERS_SQL = `
  UPDATE purchase_orders
  SET status = 'APPROVED', version = version + 1, updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const RECEIVE_PURCHASE_ORDER_SELECT_PURCHASE_ORDERS_SQL = `
  SELECT id, branch_id, supplier_id, po_number, status
  FROM purchase_orders WHERE id = $1 AND organization_id = $2 FOR UPDATE
`;

export const RECEIVE_PURCHASE_ORDER_SELECT_WAREHOUSES_SQL = `
  SELECT id, branch_id, warehouse_type FROM warehouses
  WHERE id = $1 AND organization_id = $2 AND is_active = true AND deleted_at IS NULL LIMIT 1
`;

export const RECEIVE_PURCHASE_ORDER_INSERT_GOODS_RECEIPTS_SQL = `
  INSERT INTO goods_receipts (
    id, organization_id, branch_id, warehouse_id, supplier_id, purchase_order_id,
    receipt_number, status, received_by_user_id, received_at, notes, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, $5,
    $6, 'POSTED', $7, NOW(), $8, NOW(), NOW()
  )
  RETURNING id, received_at
`;

export const SELECT_BRANCH_OR_ORG_CURRENCY_CODE_SQL = `
  SELECT COALESCE(b.currency_code, o.currency_code, 'IDR') AS currency_code
  FROM organizations o
  LEFT JOIN branches b
    ON b.id = $2 AND b.organization_id = o.id AND b.deleted_at IS NULL
  WHERE o.id = $1 AND o.deleted_at IS NULL
  LIMIT 1
`;

export const RECEIVE_PURCHASE_ORDER_SELECT_PURCHASE_ORDER_LINES_SQL = `
  SELECT pol.id, pol.product_variant_id, pol.unit_cost::text,
         ((pol.quantity_received + $4::numeric(20,6)) > pol.quantity_ordered) AS exceeds,
         p.name AS product_name,
         p.track_batch,
         p.track_expiry
  FROM purchase_order_lines pol
  JOIN product_variants pv
    ON pv.id = pol.product_variant_id AND pv.organization_id = pol.organization_id
  JOIN products p
    ON p.id = pv.product_id AND p.organization_id = pv.organization_id
  WHERE pol.id = $1 AND pol.purchase_order_id = $2 AND pol.organization_id = $3
  FOR UPDATE OF pol
`;

export const RECEIVE_PURCHASE_ORDER_INSERT_PRODUCT_BATCHES_SQL = `
  INSERT INTO product_batches (
    id, organization_id, product_variant_id, warehouse_id, batch_number,
    manufactured_at, expires_at, is_recalled, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4,
    $5::date, $6::date, false, NOW(), NOW()
  )
  ON CONFLICT (organization_id, warehouse_id, product_variant_id, batch_number)
  DO UPDATE SET expires_at = COALESCE(EXCLUDED.expires_at, product_batches.expires_at),
                updated_at = NOW()
  RETURNING id
`;

export const RECEIVE_PURCHASE_ORDER_INSERT_GOODS_RECEIPT_LINES_SQL = `
  INSERT INTO goods_receipt_lines (
    id, organization_id, goods_receipt_id, purchase_order_line_id,
    product_variant_id, product_batch_id, batch_number, expires_at,
    quantity_received, unit_cost, created_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3,
    $4, $5, $6, $7::date,
    $8::numeric(20,6), $9::numeric(20,4), NOW()
  )
  RETURNING id
`;

export const RECEIVE_PURCHASE_ORDER_UPDATE_PURCHASE_ORDER_LINES_SQL = `
  UPDATE purchase_order_lines
  SET quantity_received = quantity_received + $4::numeric(20,6), updated_at = NOW()
  WHERE id = $1 AND purchase_order_id = $2 AND organization_id = $3
`;

export const RECEIVE_PURCHASE_ORDER_SELECT_PURCHASE_ORDER_LINES_2_SQL = `
  SELECT COUNT(*)::text AS remaining
  FROM purchase_order_lines
  WHERE organization_id = $1 AND purchase_order_id = $2
    AND quantity_received < quantity_ordered
`;

export const RECEIVE_PURCHASE_ORDER_UPDATE_PURCHASE_ORDERS_SQL = `
  UPDATE purchase_orders
  SET status = $3::"PurchaseOrderStatus", version = version + 1, updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const LIST_SUPPLIER_RETURNS_SQL = `
  SELECT sr.id, sr.branch_id, sr.warehouse_id, w.name AS warehouse_name,
         sr.supplier_id, s.name AS supplier_name, sr.purchase_order_id,
         sr.return_number, sr.status::text AS status, sr.reason, sr.created_at
  FROM supplier_returns sr
  JOIN warehouses w ON w.id = sr.warehouse_id AND w.organization_id = sr.organization_id
  JOIN suppliers s ON s.id = sr.supplier_id AND s.organization_id = sr.organization_id
  WHERE sr.organization_id = $1 AND sr.branch_id = $2
  ORDER BY sr.created_at DESC
  LIMIT 50
`;

export const FIND_SUPPLIER_RETURN_BY_ID_SQL = `
  SELECT sr.id, sr.branch_id, sr.warehouse_id, w.name AS warehouse_name,
         sr.supplier_id, s.name AS supplier_name, sr.purchase_order_id,
         sr.return_number, sr.status::text AS status, sr.reason, sr.created_at
  FROM supplier_returns sr
  JOIN warehouses w ON w.id = sr.warehouse_id AND w.organization_id = sr.organization_id
  JOIN suppliers s ON s.id = sr.supplier_id AND s.organization_id = sr.organization_id
  WHERE sr.id = $1 AND sr.organization_id = $2
  LIMIT 1
`;

export const LIST_SUPPLIER_RETURN_LINES_SQL = `
  SELECT l.id, l.product_variant_id, pv.sku AS variant_sku, pv.name AS variant_name,
         l.product_batch_id, l.quantity::text AS quantity, l.unit_cost::text AS unit_cost, l.reason
  FROM supplier_return_lines l
  JOIN product_variants pv ON pv.id = l.product_variant_id AND pv.organization_id = l.organization_id
  WHERE l.organization_id = $1 AND l.supplier_return_id = $2
`;

export const INSERT_SUPPLIER_RETURN_SQL = `
  INSERT INTO supplier_returns (
    id, organization_id, branch_id, warehouse_id, supplier_id, purchase_order_id,
    return_number, status, reason, created_by_user_id, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, 'DRAFT'::"SupplierReturnStatus", $7, $8, NOW(), NOW())
  RETURNING id
`;

export const INSERT_SUPPLIER_RETURN_LINE_SQL = `
  INSERT INTO supplier_return_lines (
    id, organization_id, supplier_return_id, product_variant_id,
    product_batch_id, quantity, unit_cost, reason, created_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5::numeric(20,6), $6::numeric(20,4), $7, NOW())
`;

export const LOCK_SUPPLIER_RETURN_FOR_SHIP_SQL = `
  SELECT id, branch_id, warehouse_id, return_number, status::text AS status
  FROM supplier_returns
  WHERE id = $1 AND organization_id = $2
  FOR UPDATE
`;

export const MARK_SUPPLIER_RETURN_SHIPPED_SQL = `
  UPDATE supplier_returns
  SET status = 'SHIPPED'::"SupplierReturnStatus", updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const LOAD_PO_IN_TX_SELECT_PURCHASE_ORDERS_SQL = `
  SELECT po.id, po.organization_id, po.branch_id, po.supplier_id, s.name AS supplier_name,
         po.po_number, po.status, po.currency_code, po.subtotal::text, po.tax_total::text,
         po.total::text, po.expected_at, po.notes, po.version, po.created_at
  FROM purchase_orders po
  JOIN suppliers s ON s.id = po.supplier_id AND s.organization_id = po.organization_id
  WHERE po.id = $1 AND po.organization_id = $2
  LIMIT 1
`;

export const LOAD_PO_IN_TX_SELECT_PURCHASE_ORDER_LINES_SQL = `
  SELECT l.id, l.product_variant_id, pv.sku AS variant_sku, pv.name AS variant_name,
         l.quantity_ordered::text, l.quantity_received::text, l.unit_cost::text,
         l.tax_amount::text, l.line_total::text
  FROM purchase_order_lines l
  JOIN product_variants pv ON pv.id = l.product_variant_id AND pv.organization_id = l.organization_id
  WHERE l.organization_id = $1 AND l.purchase_order_id = $2
`;
