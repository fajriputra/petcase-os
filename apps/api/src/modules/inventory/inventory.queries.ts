export const POST_MOVEMENTS_IN_TX_SELECT_SQL = `
  SELECT ($1::numeric(20,6) = 0) AS is_zero,
         ($1::numeric(20,6) > 0) AS is_positive,
         ($1::numeric(20,6) < 0) AS is_negative,
         ROUND(ABS($1::numeric(20,6)), 4)::numeric(20,4)::text AS abs_qty_4,
         (ROUND(ABS($1::numeric(20,6)), 4) > 0) AS has_layer_qty
`;

export const POST_MOVEMENTS_IN_TX_INSERT_STOCK_BALANCES_SQL = `
  INSERT INTO stock_balances (
    id, organization_id, warehouse_id, product_variant_id, batch_id,
    quantity_on_hand, quantity_reserved, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, 0, 0, NOW())
  ON CONFLICT ON CONSTRAINT uq_stock_balances_nullsafe DO NOTHING
`;

export const POST_MOVEMENTS_IN_TX_SELECT_STOCK_BALANCES_SQL = `
  SELECT id,
         (quantity_on_hand + $5::numeric(20,6))::text AS next_qty,
         ((quantity_on_hand + $5::numeric(20,6)) < 0) AS is_negative
  FROM stock_balances
  WHERE organization_id = $1
    AND warehouse_id = $2
    AND product_variant_id = $3
    AND batch_id IS NOT DISTINCT FROM $4
  FOR UPDATE
`;

export const ADVISORY_LOCK_STOCK_RESERVATION_CHECK_SQL = `
  SELECT pg_advisory_xact_lock(hashtext('stock-reservation:' || $1 || ':' || $2 || ':' || $3))
`;

export const LOCK_VARIANT_STOCK_BALANCES_FOR_RESERVATION_CHECK_SQL = `
  SELECT id
  FROM stock_balances
  WHERE organization_id = $1
    AND warehouse_id = $2
    AND product_variant_id = $3
  ORDER BY id ASC
  FOR UPDATE
`;

export const CHECK_OUTBOUND_WITH_ACTIVE_RESERVATIONS_SQL = `
  SELECT
    (
      COALESCE((
        SELECT SUM(sb.quantity_on_hand)
        FROM stock_balances sb
        WHERE sb.organization_id = $1
          AND sb.warehouse_id = $2
          AND sb.product_variant_id = $3
      ), 0)
      - COALESCE((
        SELECT SUM(sr.quantity)
        FROM stock_reservations sr
        WHERE sr.organization_id = $1
          AND sr.warehouse_id = $2
          AND sr.product_variant_id = $3
          AND sr.status = 'ACTIVE'::"StockReservationStatus"
          AND (sr.expires_at IS NULL OR sr.expires_at > NOW())
      ), 0)
      + $4::numeric(20,6)
    ) < 0 AS exceeds_unreserved
`;

export const POST_MOVEMENTS_IN_TX_INSERT_STOCK_MOVEMENTS_SQL = `
  INSERT INTO stock_movements (
    id, organization_id, branch_id, warehouse_id, product_variant_id, batch_id,
    movement_type, quantity_delta, unit_cost, reference_type, reference_id,
    reason, idempotency_key, created_by, occurred_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, $5,
    $6::"StockMovementType", $7::numeric(20,6), $8::numeric(20,4), $9, $10,
    $11, $12, $13, NOW()
  )
  RETURNING id
`;

export const POST_MOVEMENTS_BATCH_SAFETY_CHECK_SQL = `
  SELECT id, is_recalled,
         (expires_at IS NOT NULL AND expires_at < CURRENT_DATE) AS is_expired
  FROM product_batches
  WHERE id = $1
    AND organization_id = $2
    AND warehouse_id = $3
    AND product_variant_id = $4
  LIMIT 1
`;

export const COMPUTE_WEIGHTED_AVG_UNIT_COST_SQL = `
  SELECT ROUND(
    SUM(q::numeric(20,4) * c::numeric(20,4)) / NULLIF(SUM(q::numeric(20,4)), 0),
    4
  )::numeric(20,4)::text AS avg_cost
  FROM unnest($1::text[], $2::text[]) AS t(q, c)
`;

export const SELECT_TRANSFER_CARRY_FORWARD_UNIT_COST_SQL = `
  SELECT COALESCE(
    (
      SELECT sm.unit_cost
      FROM stock_movements sm
      WHERE sm.organization_id = $1
        AND sm.reference_type = 'TRANSFER'
        AND sm.reference_id = $2
        AND sm.movement_type = 'TRANSFER_OUT'::"StockMovementType"
        AND sm.product_variant_id = $3
        AND sm.batch_id IS NOT DISTINCT FROM $4
        AND sm.unit_cost IS NOT NULL
      ORDER BY sm.occurred_at DESC
      LIMIT 1
    ),
    (
      SELECT CASE
               WHEN COALESCE(SUM(remaining_qty), 0) > 0
                 THEN ROUND(SUM(remaining_qty * unit_cost) / SUM(remaining_qty), 4)
               ELSE NULL
             END
      FROM inventory_cost_layers
      WHERE organization_id = $1
        AND warehouse_id = $5
        AND product_variant_id = $3
        AND remaining_qty > 0
    ),
    (
      SELECT unit_cost
      FROM inventory_cost_layers
      WHERE organization_id = $1
        AND product_variant_id = $3
        AND unit_cost > 0
      ORDER BY received_at DESC
      LIMIT 1
    ),
    (
      SELECT unit_cost
      FROM purchase_order_lines
      WHERE organization_id = $1
        AND product_variant_id = $3
        AND unit_cost > 0
      ORDER BY created_at DESC
      LIMIT 1
    )
  )::numeric(20,4)::text AS unit_cost
`;

export const POST_MOVEMENTS_IN_TX_UPDATE_STOCK_BALANCES_SQL = `
  UPDATE stock_balances
  SET quantity_on_hand = $2::numeric(20,6), updated_at = NOW()
  WHERE id = $1 AND organization_id = $3
`;

export const LIST_PRODUCTS_SELECT_PRODUCT_VARIANTS_SQL = `
  SELECT id, product_id, unit_of_measure_id, sku, barcode, name, base_unit,
         sell_price::text, currency_code, tax_rate_id, reorder_level::text, is_active
  FROM product_variants
  WHERE organization_id = $1 AND product_id = $2 AND deleted_at IS NULL
  ORDER BY created_at ASC
`;

export const LIST_PRODUCTS_SELECT_PRODUCT_VARIANTS_WITH_STOCK_SQL = `
  SELECT pv.id, pv.product_id, pv.unit_of_measure_id, pv.sku, pv.barcode, pv.name, pv.base_unit,
         pv.sell_price::text, pv.currency_code, pv.tax_rate_id, pv.reorder_level::text, pv.is_active,
         COALESCE((
           SELECT SUM(sb.quantity_on_hand)
           FROM stock_balances sb
           WHERE sb.organization_id = pv.organization_id
             AND sb.product_variant_id = pv.id
             AND sb.warehouse_id = $3::uuid
         ), 0)::text AS available_stock
  FROM product_variants pv
  WHERE pv.organization_id = $1 AND pv.product_id = $2 AND pv.deleted_at IS NULL
  ORDER BY pv.created_at ASC
`;

export const CREATE_PRODUCT_INSERT_PRODUCTS_SQL = `
  INSERT INTO products (
    id, organization_id, category_id, sku, name, kind, description, image_url,
    track_batch, track_expiry, is_active, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5::"ProductKind", $6, $7, $8, $9, true, NOW(), NOW())
  RETURNING id, organization_id, category_id, sku, name, kind, description, image_url,
            track_batch, track_expiry, is_active, created_at
`;

export const ADD_PRODUCT_VARIANT_SELECT_PRODUCTS_SQL = `SELECT id FROM products WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL LIMIT 1`;

export function buildListWarehousesSql(whereClause: string): string {
  return `
  SELECT id, organization_id, branch_id, code, name, warehouse_type,
         blind_stock_opname, is_active, created_at
  FROM warehouses
  WHERE ${whereClause}
  ORDER BY branch_id NULLS FIRST, name ASC
`;
}

export const CREATE_WAREHOUSE_INSERT_WAREHOUSES_SQL = `
  INSERT INTO warehouses (
    id, organization_id, branch_id, code, name, warehouse_type,
    blind_stock_opname, is_active, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, true, NOW(), NOW())
  RETURNING id, organization_id, branch_id, code, name, warehouse_type,
            blind_stock_opname, is_active, created_at
`;

export const LIST_STOCK_COUNTS_SELECT_STOCK_COUNTS_SQL = `SELECT id FROM stock_counts WHERE organization_id = $1 ORDER BY created_at DESC LIMIT 50`;

export const LIST_STOCK_COUNTS_SCOPED_SELECT_STOCK_COUNTS_SQL = `SELECT id FROM stock_counts WHERE organization_id = $1 AND (branch_id IS NULL OR branch_id = ANY($2::uuid[])) ORDER BY created_at DESC LIMIT 50`;

export const CREATE_STOCK_COUNT_SELECT_ORGANIZATION_LOCALIZATIONS_SQL = `SELECT blind_stock_opname FROM organization_localizations WHERE organization_id = $1 LIMIT 1`;

export const CREATE_STOCK_COUNT_INSERT_STOCK_COUNTS_SQL = `
  INSERT INTO stock_counts (
    id, organization_id, branch_id, warehouse_id, count_number, status,
    is_blind_count, notes, started_by_user_id, version, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, 'IN_PROGRESS',
    $5, $6, $7, 1, NOW(), NOW()
  )
  RETURNING id
`;

export const CREATE_STOCK_COUNT_SELECT_STOCK_BALANCES_SQL = `
  SELECT product_variant_id, batch_id, quantity_on_hand::text
  FROM stock_balances
  WHERE organization_id = $1 AND warehouse_id = $2
`;

export const CREATE_STOCK_COUNT_INSERT_STOCK_COUNT_LINES_SQL = `
  INSERT INTO stock_count_lines (
    id, organization_id, stock_count_id, product_variant_id, batch_id,
    system_quantity, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5::numeric(20,6), NOW(), NOW())
`;

export const UPDATE_STOCK_COUNT_LINES_SELECT_STOCK_COUNTS_SQL = `SELECT status, branch_id FROM stock_counts WHERE id = $1 AND organization_id = $2 FOR UPDATE`;

export const UPDATE_STOCK_COUNT_LINES_UPDATE_STOCK_COUNT_LINES_SQL = `
  UPDATE stock_count_lines
  SET counted_quantity = $4::numeric(20,6),
      variance_quantity = ($4::numeric(20,6) - system_quantity),
      reason = COALESCE($5, reason),
      updated_at = NOW()
  WHERE id = $1 AND stock_count_id = $2 AND organization_id = $3
`;

export const SUBMIT_STOCK_COUNT_SELECT_STOCK_COUNTS_SQL = `SELECT status, version, branch_id FROM stock_counts WHERE id = $1 AND organization_id = $2 FOR UPDATE`;

export const SUBMIT_STOCK_COUNT_COUNT_UNCOUNTED_LINES_SQL = `
  SELECT COUNT(*)::int AS uncounted
  FROM stock_count_lines
  WHERE organization_id = $1 AND stock_count_id = $2 AND counted_quantity IS NULL
`;

export const SUBMIT_STOCK_COUNT_UPDATE_STOCK_COUNTS_SQL = `
  UPDATE stock_counts
  SET status = 'SUBMITTED', submitted_at = NOW(), version = version + 1, updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const APPROVE_STOCK_COUNT_SELECT_STOCK_COUNTS_SQL = `
  SELECT id, branch_id, warehouse_id, count_number, status, version
  FROM stock_counts WHERE id = $1 AND organization_id = $2 FOR UPDATE
`;

export const APPROVE_STOCK_COUNT_SELECT_STOCK_COUNT_LINES_SQL = `
  SELECT product_variant_id, batch_id, variance_quantity::text,
         (variance_quantity IS NOT NULL AND variance_quantity <> 0) AS is_non_zero
  FROM stock_count_lines
  WHERE organization_id = $1 AND stock_count_id = $2
`;

export const APPROVE_STOCK_COUNT_UPDATE_STOCK_COUNTS_SQL = `
  UPDATE stock_counts
  SET status = 'APPROVED', approved_by_user_id = $3, approved_at = NOW(),
      version = version + 1, updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const LIST_STOCK_TRANSFERS_SELECT_STOCK_TRANSFERS_SQL = `SELECT id FROM stock_transfers WHERE organization_id = $1 ORDER BY created_at DESC LIMIT 50`;

export const LIST_STOCK_TRANSFERS_SCOPED_SELECT_STOCK_TRANSFERS_SQL = `
  SELECT st.id
  FROM stock_transfers st
  JOIN warehouses ws
    ON ws.id = st.source_warehouse_id AND ws.organization_id = st.organization_id
  JOIN warehouses wd
    ON wd.id = st.destination_warehouse_id AND wd.organization_id = st.organization_id
  WHERE st.organization_id = $1
    AND (
      ws.branch_id = ANY($2::uuid[])
      OR wd.branch_id = ANY($2::uuid[])
      OR (ws.branch_id IS NULL AND wd.branch_id IS NULL)
    )
  ORDER BY st.created_at DESC
  LIMIT 50
`;

export const CREATE_STOCK_TRANSFER_INSERT_STOCK_TRANSFERS_SQL = `
  INSERT INTO stock_transfers (
    id, organization_id, transfer_number, source_warehouse_id, destination_warehouse_id,
    status, notes, created_by_user_id, version, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, 'DRAFT', $5, $6, 1, NOW(), NOW())
  RETURNING id
`;

export const CREATE_STOCK_TRANSFER_INSERT_STOCK_TRANSFER_LINES_SQL = `
  INSERT INTO stock_transfer_lines (
    id, organization_id, stock_transfer_id, product_variant_id, source_batch_id,
    quantity_requested, quantity_shipped, quantity_received, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5::numeric(20,6), 0, 0, NOW(), NOW())
`;

export const SHIP_STOCK_TRANSFER_SELECT_STOCK_TRANSFERS_SQL = `
  SELECT id, transfer_number, source_warehouse_id, status, version
  FROM stock_transfers WHERE id = $1 AND organization_id = $2 FOR UPDATE
`;

export const SHIP_STOCK_TRANSFER_SELECT_STOCK_TRANSFER_LINES_SQL = `
  SELECT id, product_variant_id, source_batch_id, quantity_requested::text
  FROM stock_transfer_lines WHERE organization_id = $1 AND stock_transfer_id = $2
`;

export const SHIP_STOCK_TRANSFER_UPDATE_STOCK_TRANSFER_LINES_SQL = `
  UPDATE stock_transfer_lines
  SET quantity_shipped = quantity_requested, updated_at = NOW()
  WHERE organization_id = $1 AND stock_transfer_id = $2
`;

export const SHIP_STOCK_TRANSFER_UPDATE_STOCK_TRANSFERS_SQL = `
  UPDATE stock_transfers
  SET status = 'SHIPPED', shipped_by_user_id = $3, shipped_at = NOW(),
      version = version + 1, updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const RECEIVE_STOCK_TRANSFER_SELECT_STOCK_TRANSFERS_SQL = `
  SELECT id, transfer_number, source_warehouse_id, destination_warehouse_id, status, version
  FROM stock_transfers WHERE id = $1 AND organization_id = $2 FOR UPDATE
`;

export const RECEIVE_STOCK_TRANSFER_SELECT_STOCK_TRANSFER_LINES_SQL = `
  SELECT id, product_variant_id, source_batch_id, quantity_shipped::text
  FROM stock_transfer_lines WHERE organization_id = $1 AND stock_transfer_id = $2
`;

export const RECEIVE_STOCK_TRANSFER_SELECT_PRODUCT_BATCHES_SQL = `
  SELECT batch_number, manufactured_at, expires_at, is_recalled
  FROM product_batches WHERE id = $1 AND organization_id = $2 LIMIT 1
`;

export const RECEIVE_STOCK_TRANSFER_INSERT_PRODUCT_BATCHES_SQL = `
  INSERT INTO product_batches (
    id, organization_id, product_variant_id, warehouse_id, batch_number,
    manufactured_at, expires_at, is_recalled, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, NOW(), NOW())
  ON CONFLICT (organization_id, warehouse_id, product_variant_id, batch_number)
  DO UPDATE SET
    is_recalled = (product_batches.is_recalled OR EXCLUDED.is_recalled),
    updated_at = NOW()
  RETURNING id
`;

export const RECEIVE_STOCK_TRANSFER_UPDATE_STOCK_TRANSFER_LINES_SQL = `
  UPDATE stock_transfer_lines
  SET quantity_received = quantity_shipped, updated_at = NOW()
  WHERE organization_id = $1 AND stock_transfer_id = $2
`;

export const RECEIVE_STOCK_TRANSFER_UPDATE_STOCK_TRANSFERS_SQL = `
  UPDATE stock_transfers
  SET status = 'RECEIVED', received_by_user_id = $3, received_at = NOW(),
      version = version + 1, updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const INSERT_VARIANT_IN_TX_INSERT_PRODUCT_VARIANTS_SQL = `
  INSERT INTO product_variants (
    id, organization_id, product_id, unit_of_measure_id, sku, barcode, name,
    base_unit, sell_price, currency_code, tax_rate_id, reorder_level, is_active,
    created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, $5, $6,
    $7, $8::numeric(20,4), $9, $10, $11::numeric(20,6), true,
    NOW(), NOW()
  )
  RETURNING id, product_id, unit_of_measure_id, sku, barcode, name, base_unit,
            sell_price::text, currency_code, tax_rate_id, reorder_level::text, is_active
`;

export const ASSERT_WAREHOUSE_ACCESSIBLE_IN_TX_SELECT_WAREHOUSES_SQL = `
  SELECT id, branch_id, blind_stock_opname, is_active
  FROM warehouses WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL LIMIT 1
`;

export const SELECT_WAREHOUSE_BRANCH_FOR_SCOPE_SQL = `
  SELECT id, branch_id
  FROM warehouses
  WHERE id = $1 AND organization_id = $2
  LIMIT 1
`;

export const SELECT_ORGANIZATION_TIMEZONE_SQL = `
  SELECT timezone
  FROM organization_localizations
  WHERE organization_id = $1
  LIMIT 1
`;

export const SELECT_BRANCH_OR_ORG_CURRENCY_CODE_SQL = `
  SELECT COALESCE(b.currency_code, o.currency_code, 'IDR') AS currency_code
  FROM organizations o
  LEFT JOIN branches b
    ON b.id = $2 AND b.organization_id = o.id AND b.deleted_at IS NULL
  WHERE o.id = $1 AND o.deleted_at IS NULL
  LIMIT 1
`;

export const LOAD_STOCK_COUNT_IN_TX_SELECT_STOCK_COUNTS_SQL = `
  SELECT sc.id, sc.organization_id, sc.branch_id, sc.warehouse_id, w.name AS warehouse_name,
         sc.count_number, sc.status, sc.is_blind_count, sc.notes, sc.version, sc.created_at
  FROM stock_counts sc
  JOIN warehouses w ON w.id = sc.warehouse_id AND w.organization_id = sc.organization_id
  WHERE sc.id = $1 AND sc.organization_id = $2
  LIMIT 1
`;

export const LOAD_STOCK_COUNT_IN_TX_SELECT_STOCK_COUNT_LINES_SQL = `
  SELECT l.id, l.product_variant_id, pv.sku AS variant_sku, pv.name AS variant_name,
         l.batch_id, pb.batch_number, l.system_quantity::text, l.counted_quantity::text,
         l.variance_quantity::text, l.reason
  FROM stock_count_lines l
  JOIN product_variants pv ON pv.id = l.product_variant_id AND pv.organization_id = l.organization_id
  LEFT JOIN product_batches pb ON pb.id = l.batch_id AND pb.organization_id = l.organization_id
  WHERE l.organization_id = $1 AND l.stock_count_id = $2
  ORDER BY pv.name ASC
`;

export const LOAD_STOCK_TRANSFER_IN_TX_SELECT_STOCK_TRANSFERS_SQL = `
  SELECT st.id, st.organization_id, st.transfer_number,
         st.source_warehouse_id, ws.name AS source_warehouse_name,
         st.destination_warehouse_id, wd.name AS destination_warehouse_name,
         st.status, st.notes, st.version, st.created_at
  FROM stock_transfers st
  JOIN warehouses ws ON ws.id = st.source_warehouse_id AND ws.organization_id = st.organization_id
  JOIN warehouses wd ON wd.id = st.destination_warehouse_id AND wd.organization_id = st.organization_id
  WHERE st.id = $1 AND st.organization_id = $2
  LIMIT 1
`;

export const LOAD_STOCK_TRANSFER_IN_TX_SELECT_STOCK_TRANSFER_LINES_SQL = `
  SELECT l.id, l.product_variant_id, pv.sku AS variant_sku, pv.name AS variant_name,
         l.source_batch_id, l.quantity_requested::text, l.quantity_shipped::text,
         l.quantity_received::text, l.discrepancy_note
  FROM stock_transfer_lines l
  JOIN product_variants pv ON pv.id = l.product_variant_id AND pv.organization_id = l.organization_id
  WHERE l.organization_id = $1 AND l.stock_transfer_id = $2
`;

export const SELECT_FALLBACK_UNIT_COST_SQL = `
  SELECT COALESCE(
    (SELECT unit_cost FROM purchase_order_lines
     WHERE organization_id = $1 AND product_variant_id = $2 AND unit_cost > 0
     ORDER BY created_at DESC LIMIT 1),
    (SELECT unit_cost FROM inventory_cost_layers
     WHERE organization_id = $1 AND product_variant_id = $2 AND unit_cost > 0
     ORDER BY received_at DESC LIMIT 1),
    (SELECT NULLIF(sell_price, 0) FROM product_variants
     WHERE organization_id = $1 AND id = $2 LIMIT 1)
  )::numeric(20,4)::text AS fallback_cost
`;

export const INSERT_COST_LAYER_FIFO_SQL = `
  INSERT INTO inventory_cost_layers (
    id, organization_id, warehouse_id, product_variant_id, stock_movement_id,
    valuation_method, unit_cost, initial_qty, remaining_qty,
    received_at, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4,
    'FIFO'::"CostValuationMethod", $5::numeric(20,4), $6::numeric(20,4), $6::numeric(20,4),
    NOW(), NOW(), NOW()
  )
`;

export const LOCK_OPEN_COST_LAYERS_FIFO_SQL = `
  SELECT id
  FROM inventory_cost_layers
  WHERE organization_id = $1
    AND warehouse_id = $2
    AND product_variant_id = $3
    AND remaining_qty > 0
  ORDER BY received_at ASC, created_at ASC
  FOR UPDATE
`;

export const CONSUME_COST_LAYER_FIFO_SQL = `
  UPDATE inventory_cost_layers AS icl
  SET remaining_qty = (icl.remaining_qty - LEAST(icl.remaining_qty, $3::numeric(20,4)))::numeric(20,4),
      updated_at = NOW()
  FROM (
    SELECT id, remaining_qty AS prev_remaining_qty, unit_cost
    FROM inventory_cost_layers
    WHERE id = $1 AND organization_id = $2
  ) AS prev
  WHERE icl.id = prev.id AND icl.organization_id = $2
  RETURNING
    LEAST(prev.prev_remaining_qty, $3::numeric(20,4))::numeric(20,4)::text AS consumed_qty,
    prev.unit_cost::numeric(20,4)::text AS unit_cost,
    GREATEST($3::numeric(20,4) - prev.prev_remaining_qty, 0)::numeric(20,4)::text AS next_need,
    (GREATEST($3::numeric(20,4) - prev.prev_remaining_qty, 0) <= 0) AS is_done
`;

export function buildListWarehouseLocationsSql(whereClause: string): string {
  return `
  SELECT id, warehouse_id, code, name, is_active, created_at
  FROM warehouse_locations
  WHERE ${whereClause}
  ORDER BY code ASC
`;
}

export const INSERT_WAREHOUSE_LOCATION_SQL = `
  INSERT INTO warehouse_locations (
    id, organization_id, warehouse_id, code, name, is_active, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, true, NOW(), NOW())
  RETURNING id, warehouse_id, code, name, is_active, created_at
`;

export const POST_MOVEMENTS_IN_TX_SELECT_RECORDS_SQL = `SELECT ($1::numeric(20,4) >= 0) AS ok`;

export function buildGetValuationFifoWacWITHStockBalancesSql(
  whereClause: string,
  limitClause = 'LIMIT 500',
): string {
  return `WITH bal AS (
           SELECT organization_id, warehouse_id, product_variant_id,
                  COALESCE(SUM(quantity_on_hand), 0)::numeric(20,4) AS stock_on_hand_qty
           FROM stock_balances
           WHERE organization_id = $1
           GROUP BY organization_id, warehouse_id, product_variant_id
         ),
         layers AS (
           SELECT organization_id, warehouse_id, product_variant_id,
                  COALESCE(SUM(remaining_qty), 0)::numeric(20,4) AS layer_remaining_qty,
                  COUNT(*)::int AS active_layers_count,
                  COALESCE(SUM(remaining_qty * unit_cost), 0)::numeric(20,4) AS fifo_total_value
           FROM inventory_cost_layers
           WHERE organization_id = $1 AND remaining_qty > 0
           GROUP BY organization_id, warehouse_id, product_variant_id
         ),
         keys AS (
           SELECT organization_id, warehouse_id, product_variant_id FROM bal
           UNION
           SELECT organization_id, warehouse_id, product_variant_id FROM layers
         ),
         computed AS (
           SELECT
             keys.warehouse_id,
             w.name AS warehouse_name,
             keys.product_variant_id,
             pv.sku AS variant_sku,
             pv.name AS variant_name,
             p.name AS product_name,
             pv.base_unit,
             COALESCE(bal.stock_on_hand_qty, 0)::numeric(20,4) AS stock_on_hand_qty,
             COALESCE(layers.layer_remaining_qty, 0)::numeric(20,4) AS layer_remaining_qty,
             COALESCE(layers.active_layers_count, 0)::int AS active_layers_count,
             COALESCE(layers.fifo_total_value, 0)::numeric(20,4) AS fifo_total_value,
             CASE
               WHEN COALESCE(layers.layer_remaining_qty, 0) > 0
                 THEN ROUND(layers.fifo_total_value / layers.layer_remaining_qty, 4)
               ELSE 0::numeric(20,4)
             END AS wac_unit_cost,
             GREATEST(
               COALESCE(bal.stock_on_hand_qty, 0) - COALESCE(layers.layer_remaining_qty, 0),
               0
             )::numeric(20,4) AS legacy_unlayered_qty,
             pv.sell_price::numeric(20,4) AS fallback_sell_price
           FROM keys
           JOIN warehouses w
             ON w.id = keys.warehouse_id AND w.organization_id = keys.organization_id
           JOIN product_variants pv
             ON pv.id = keys.product_variant_id AND pv.organization_id = keys.organization_id
           JOIN products p
             ON p.id = pv.product_id AND p.organization_id = pv.organization_id
           LEFT JOIN bal
             ON bal.organization_id = keys.organization_id
            AND bal.warehouse_id = keys.warehouse_id
            AND bal.product_variant_id = keys.product_variant_id
           LEFT JOIN layers
             ON layers.organization_id = keys.organization_id
            AND layers.warehouse_id = keys.warehouse_id
            AND layers.product_variant_id = keys.product_variant_id
           WHERE ${whereClause}
             AND (COALESCE(bal.stock_on_hand_qty, 0) > 0 OR COALESCE(layers.layer_remaining_qty, 0) > 0)
         )
         SELECT
           warehouse_id,
           warehouse_name,
           product_variant_id,
           variant_sku,
           variant_name,
           product_name,
           base_unit,
           stock_on_hand_qty::text,
           layer_remaining_qty::text,
           active_layers_count,
           fifo_total_value::text,
           wac_unit_cost::text,
           legacy_unlayered_qty::text,
           ROUND(
             legacy_unlayered_qty * COALESCE(NULLIF(wac_unit_cost, 0), fallback_sell_price),
             4
           )::numeric(20,4)::text AS legacy_estimated_value,
           (
             fifo_total_value + ROUND(
               legacy_unlayered_qty * COALESCE(NULLIF(wac_unit_cost, 0), fallback_sell_price),
               4
             )
           )::numeric(20,4)::text AS total_estimated_value
         FROM computed
         ORDER BY warehouse_name ASC, product_name ASC, variant_name ASC
         ${limitClause}`;
}

export function buildGetValuationFifoWacWITHStockBalancesSql2(whereClause: string): string {
  return `WITH bal AS (
           SELECT organization_id, warehouse_id, product_variant_id,
                  COALESCE(SUM(quantity_on_hand), 0)::numeric(20,4) AS stock_on_hand_qty
           FROM stock_balances
           WHERE organization_id = $1
           GROUP BY organization_id, warehouse_id, product_variant_id
         ),
         layers AS (
           SELECT organization_id, warehouse_id, product_variant_id,
                  COALESCE(SUM(remaining_qty), 0)::numeric(20,4) AS layer_remaining_qty,
                  COUNT(*)::int AS active_layers_count,
                  COALESCE(SUM(remaining_qty * unit_cost), 0)::numeric(20,4) AS fifo_total_value
           FROM inventory_cost_layers
           WHERE organization_id = $1 AND remaining_qty > 0
           GROUP BY organization_id, warehouse_id, product_variant_id
         ),
         keys AS (
           SELECT organization_id, warehouse_id, product_variant_id FROM bal
           UNION
           SELECT organization_id, warehouse_id, product_variant_id FROM layers
         ),
         computed AS (
           SELECT
             COALESCE(layers.active_layers_count, 0)::int AS active_layers_count,
             COALESCE(layers.fifo_total_value, 0)::numeric(20,4) AS fifo_total_value,
             ROUND(
               GREATEST(COALESCE(bal.stock_on_hand_qty, 0) - COALESCE(layers.layer_remaining_qty, 0), 0)
               * COALESCE(
                   NULLIF(
                     CASE WHEN COALESCE(layers.layer_remaining_qty, 0) > 0
                       THEN ROUND(layers.fifo_total_value / layers.layer_remaining_qty, 4)
                       ELSE 0::numeric(20,4)
                     END,
                     0
                   ),
                   pv.sell_price::numeric(20,4)
                 ),
               4
             )::numeric(20,4) AS legacy_estimated_value
           FROM keys
           JOIN warehouses w
             ON w.id = keys.warehouse_id AND w.organization_id = keys.organization_id
           JOIN product_variants pv
             ON pv.id = keys.product_variant_id AND pv.organization_id = keys.organization_id
           JOIN products p
             ON p.id = pv.product_id AND p.organization_id = pv.organization_id
           LEFT JOIN bal
             ON bal.organization_id = keys.organization_id
            AND bal.warehouse_id = keys.warehouse_id
            AND bal.product_variant_id = keys.product_variant_id
           LEFT JOIN layers
             ON layers.organization_id = keys.organization_id
            AND layers.warehouse_id = keys.warehouse_id
            AND layers.product_variant_id = keys.product_variant_id
           WHERE ${whereClause}
             AND (COALESCE(bal.stock_on_hand_qty, 0) > 0 OR COALESCE(layers.layer_remaining_qty, 0) > 0)
         )
         SELECT
           COALESCE(SUM(fifo_total_value), 0)::numeric(20,4)::text AS total_fifo_value,
           COALESCE(SUM(legacy_estimated_value), 0)::numeric(20,4)::text AS total_legacy_estimated_value,
           COALESCE(SUM(fifo_total_value + legacy_estimated_value), 0)::numeric(20,4)::text AS grand_total_value,
           COALESCE(SUM(active_layers_count), 0)::int AS total_active_layers
         FROM computed`;
}

export function buildCountProductsSELECTSql(whereClause: string): string {
  return `SELECT COUNT(*)::int AS total FROM products p WHERE ${whereClause}`;
}

export function buildListProductsSELECTProductsSql(
  whereClause: string,
  limitClause = 'LIMIT 100',
): string {
  return `SELECT p.id, p.organization_id, p.category_id, p.sku, p.name, p.kind, p.description,
                p.image_url, p.track_batch, p.track_expiry, p.is_active, p.created_at
         FROM products p
         WHERE ${whereClause}
         ORDER BY p.created_at DESC ${limitClause}`;
}

export function buildUpdateProductUPDATEProductsSql(setClause: string): string {
  return `UPDATE products SET ${setClause} WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL RETURNING id, organization_id, category_id, sku, name, kind, description, image_url, track_batch, track_expiry, is_active`;
}

export function buildUpdateProductVariantUPDATEProductVariantsSql(setClause: string): string {
  return `UPDATE product_variants
         SET ${setClause}
         WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
         RETURNING id, product_id, unit_of_measure_id, sku, barcode, name, base_unit,
                   sell_price::text, currency_code, tax_rate_id, reorder_level::text, is_active`;
}

export function buildListBalancesSELECTStockBalancesSql(whereClause: string): string {
  return `SELECT sb.id, sb.warehouse_id, w.branch_id AS warehouse_branch_id, w.name AS warehouse_name,
                sb.product_variant_id, pv.sku AS variant_sku, pv.name AS variant_name,
                p.name AS product_name, pv.base_unit,
                sb.batch_id, pb.batch_number, pb.expires_at, pb.is_recalled,
                sb.quantity_on_hand::text, sb.quantity_reserved::text,
                GREATEST(sb.quantity_on_hand - sb.quantity_reserved, 0)::text AS available_quantity,
                sb.updated_at
         FROM stock_balances sb
         JOIN warehouses w ON w.id = sb.warehouse_id AND w.organization_id = sb.organization_id
         JOIN product_variants pv ON pv.id = sb.product_variant_id AND pv.organization_id = sb.organization_id
         JOIN products p ON p.id = pv.product_id AND p.organization_id = sb.organization_id
         LEFT JOIN product_batches pb ON pb.id = sb.batch_id AND pb.organization_id = sb.organization_id
         WHERE ${whereClause}
         ORDER BY w.name ASC, p.name ASC, pb.expires_at ASC NULLS LAST
         LIMIT 200`;
}

export function buildListMovementsSELECTStockMovementsSql(whereClause: string): string {
  return `SELECT sm.id, sm.warehouse_id, w.name AS warehouse_name,
                sm.product_variant_id, p.name AS product_name,
                pv.sku AS variant_sku, pv.name AS variant_name, pv.base_unit,
                sm.batch_id, pb.batch_number, sm.movement_type, sm.quantity_delta::text,
                sm.unit_cost::text, sm.reference_type, sm.reference_id, sm.reason,
                EXISTS (
                  SELECT 1
                  FROM stock_movements rev
                  WHERE rev.organization_id = sm.organization_id
                    AND rev.reference_type = 'MOVEMENT_REVERSAL'
                    AND rev.reference_id = sm.id
                ) AS is_reversed,
                sm.occurred_at
         FROM stock_movements sm
         JOIN warehouses w ON w.id = sm.warehouse_id AND w.organization_id = sm.organization_id
         JOIN product_variants pv ON pv.id = sm.product_variant_id AND pv.organization_id = sm.organization_id
         JOIN products p ON p.id = pv.product_id AND p.organization_id = sm.organization_id
         LEFT JOIN product_batches pb ON pb.id = sm.batch_id AND pb.organization_id = sm.organization_id
         WHERE ${whereClause}
         ORDER BY sm.occurred_at DESC
         LIMIT 200`;
}
