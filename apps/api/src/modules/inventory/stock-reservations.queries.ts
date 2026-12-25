export const LIST_STOCK_RESERVATIONS_SQL = `
  SELECT
    sr.id, sr.branch_id, sr.warehouse_id, w.name AS warehouse_name,
    sr.product_variant_id, p.name || ' — ' || pv.name AS product_name, pv.sku,
    sr.source_type::text AS source_type, sr.source_id, sr.quantity::text AS quantity,
    sr.status::text AS status, sr.notes, sr.expires_at, sr.released_at, sr.created_at
  FROM stock_reservations sr
  JOIN warehouses w ON w.id = sr.warehouse_id AND w.organization_id = sr.organization_id
  JOIN product_variants pv ON pv.id = sr.product_variant_id AND pv.organization_id = sr.organization_id
  JOIN products p ON p.id = pv.product_id AND p.organization_id = pv.organization_id
  WHERE sr.organization_id = $1 AND sr.branch_id = $2
    AND ($3::text IS NULL OR sr.status::text = $3)
  ORDER BY sr.created_at DESC
  LIMIT 100
`;

export const INSERT_MANUAL_STOCK_RESERVATION_SQL = `
  INSERT INTO stock_reservations (
    id, organization_id, branch_id, warehouse_id, product_variant_id,
    source_type, source_id, quantity, status, notes, expires_at, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4,
    $5::"StockReservationSource", $6, $7::numeric, 'ACTIVE', $8, NOW() + INTERVAL '24 hours', NOW(), NOW()
  )
  RETURNING id
`;

export const SELECT_STOCK_RESERVATION_VIEW_SQL = `
  SELECT
    sr.id, sr.branch_id, sr.warehouse_id, w.name AS warehouse_name,
    sr.product_variant_id, p.name || ' — ' || pv.name AS product_name, pv.sku,
    sr.source_type::text AS source_type, sr.source_id, sr.quantity::text AS quantity,
    sr.status::text AS status, sr.notes, sr.expires_at, sr.released_at, sr.created_at
  FROM stock_reservations sr
  JOIN warehouses w ON w.id = sr.warehouse_id AND w.organization_id = sr.organization_id
  JOIN product_variants pv ON pv.id = sr.product_variant_id AND pv.organization_id = sr.organization_id
  JOIN products p ON p.id = pv.product_id AND p.organization_id = pv.organization_id
  WHERE sr.organization_id = $1 AND sr.id = $2
  LIMIT 1
`;

export const SELECT_WAREHOUSE_FOR_RESERVATION_SQL = `
  SELECT id, branch_id
  FROM warehouses
  WHERE id = $1 AND organization_id = $2 AND is_active = true AND deleted_at IS NULL
  LIMIT 1
`;

export const LOCK_STOCK_BALANCES_FOR_RESERVATION_SQL = `
  SELECT id
  FROM stock_balances
  WHERE organization_id = $1 AND warehouse_id = $2 AND product_variant_id = $3
  ORDER BY id ASC
  FOR UPDATE
`;

export const ADVISORY_LOCK_STOCK_RESERVATION_SQL = `
  SELECT pg_advisory_xact_lock(hashtext('stock-reservation:' || $1 || ':' || $2 || ':' || $3))
`;

export const CREATE_SELECT_STOCK_BALANCES_SQL = `SELECT
           COALESCE((SELECT SUM(quantity_on_hand) FROM stock_balances WHERE organization_id = $1 AND warehouse_id = $2 AND product_variant_id = $3), 0)::text AS on_hand,
           COALESCE((SELECT SUM(quantity) FROM stock_reservations WHERE organization_id = $1 AND warehouse_id = $2 AND product_variant_id = $3 AND status = 'ACTIVE' AND (expires_at IS NULL OR expires_at > NOW())), 0)::text AS reserved,
           (
             COALESCE((SELECT SUM(quantity_on_hand) FROM stock_balances WHERE organization_id = $1 AND warehouse_id = $2 AND product_variant_id = $3), 0)
             - COALESCE((SELECT SUM(quantity) FROM stock_reservations WHERE organization_id = $1 AND warehouse_id = $2 AND product_variant_id = $3 AND status = 'ACTIVE' AND (expires_at IS NULL OR expires_at > NOW())), 0)
             - $4::numeric
           )::text AS net_available,
           (
             (
               COALESCE((SELECT SUM(quantity_on_hand) FROM stock_balances WHERE organization_id = $1 AND warehouse_id = $2 AND product_variant_id = $3), 0)
               - COALESCE((SELECT SUM(quantity) FROM stock_reservations WHERE organization_id = $1 AND warehouse_id = $2 AND product_variant_id = $3 AND status = 'ACTIVE' AND (expires_at IS NULL OR expires_at > NOW())), 0)
               - $4::numeric
             ) < 0
           ) AS is_insufficient`;

export const RELEASE_UPDATE_STOCK_RESERVATIONS_SQL = `UPDATE stock_reservations
         SET status = 'RELEASED', released_at = NOW(), updated_at = NOW()
         WHERE organization_id = $1 AND id = $2 AND branch_id = $3 AND status = 'ACTIVE'
         RETURNING id, branch_id`;
