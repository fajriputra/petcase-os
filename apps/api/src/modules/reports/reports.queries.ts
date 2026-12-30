export const SELECT_ORG_CURRENCY_SQL = `
  SELECT currency_code, slug, name FROM organizations WHERE id = $1 LIMIT 1
`;

export const SELECT_REPORTS_TOTALS_SQL = `
  SELECT
    COALESCE((
      SELECT SUM(GREATEST(0, COALESCE(amount_paid, 0) - COALESCE(amount_credited, 0))) FROM invoices
      WHERE organization_id = $1
        AND status IN ('ISSUED', 'PARTIALLY_PAID', 'PAID')
        AND ($2::uuid IS NULL OR branch_id = $2)
        AND ($5::uuid[] IS NULL OR branch_id = ANY($5::uuid[]))
        AND created_at >= $3::timestamptz AND created_at <= $4::timestamptz
    ), 0)::numeric(20,4)::text AS paid_revenue,
    COALESCE((
      SELECT SUM(amount) FROM expenses
      WHERE organization_id = $1
        AND ($2::uuid IS NULL OR branch_id = $2)
        AND ($5::uuid[] IS NULL OR branch_id = ANY($5::uuid[]))
        AND incurred_date >= $3::date AND incurred_date <= $4::date
    ), 0)::numeric(20,4)::text AS operating_expenses,
    (
      COALESCE((
        SELECT SUM(GREATEST(0, COALESCE(amount_paid, 0) - COALESCE(amount_credited, 0))) FROM invoices
        WHERE organization_id = $1
          AND status IN ('ISSUED', 'PARTIALLY_PAID', 'PAID')
          AND ($2::uuid IS NULL OR branch_id = $2)
          AND ($5::uuid[] IS NULL OR branch_id = ANY($5::uuid[]))
          AND created_at >= $3::timestamptz AND created_at <= $4::timestamptz
      ), 0)
      - COALESCE((
        SELECT SUM(amount) FROM expenses
        WHERE organization_id = $1
          AND ($2::uuid IS NULL OR branch_id = $2)
          AND ($5::uuid[] IS NULL OR branch_id = ANY($5::uuid[]))
          AND incurred_date >= $3::date AND incurred_date <= $4::date
      ), 0)
    )::numeric(20,4)::text AS net_margin,
    (
      SELECT COUNT(*)::int FROM invoices
      WHERE organization_id = $1
        AND status <> 'VOIDED'::"InvoiceStatus"
        AND ($2::uuid IS NULL OR branch_id = $2)
        AND ($5::uuid[] IS NULL OR branch_id = ANY($5::uuid[]))
        AND created_at >= $3::timestamptz AND created_at <= $4::timestamptz
    ) AS invoices_count,
    (
      SELECT COUNT(*)::int FROM encounters
      WHERE organization_id = $1
        AND status <> 'VOIDED'::"EncounterStatus"
        AND ($2::uuid IS NULL OR branch_id = $2)
        AND ($5::uuid[] IS NULL OR branch_id = ANY($5::uuid[]))
        AND created_at >= $3::timestamptz AND created_at <= $4::timestamptz
    ) AS encounters_count,
    (
      SELECT COUNT(*)::int FROM storefront_orders
      WHERE organization_id = $1
        AND status <> 'CANCELLED'::"StorefrontOrderStatus"
        AND ($2::uuid IS NULL OR branch_id = $2)
        AND ($5::uuid[] IS NULL OR branch_id = ANY($5::uuid[]))
        AND created_at >= $3::timestamptz AND created_at <= $4::timestamptz
    ) AS storefront_orders_count,
    COALESCE((
      SELECT SUM(total_amount) FROM storefront_orders
      WHERE organization_id = $1
        AND status NOT IN ('PENDING_PAYMENT'::"StorefrontOrderStatus", 'CANCELLED'::"StorefrontOrderStatus")
        AND (
          status = 'COMPLETED'::"StorefrontOrderStatus"
          OR invoice_id IS NOT NULL
          OR NOT EXISTS (
            SELECT 1 FROM external_references er
            WHERE er.organization_id = storefront_orders.organization_id
              AND er.entity_type = 'STOREFRONT_ORDER_PAYMENT'
              AND er.entity_id = storefront_orders.id
              AND er.metadata->>'payment_method' = 'PAY_ON_DELIVERY'
              AND COALESCE(er.metadata->>'payment_status', 'PENDING') <> 'PAID'
          )
        )
        AND ($2::uuid IS NULL OR branch_id = $2)
        AND ($5::uuid[] IS NULL OR branch_id = ANY($5::uuid[]))
        AND created_at >= $3::timestamptz AND created_at <= $4::timestamptz
    ), 0)::numeric(20,4)::text AS storefront_revenue,
    (
      SELECT COUNT(*)::int FROM lab_orders
      WHERE organization_id = $1
        AND status <> 'CANCELLED'::"LabOrderStatus"
        AND ($2::uuid IS NULL OR branch_id = $2)
        AND ($5::uuid[] IS NULL OR branch_id = ANY($5::uuid[]))
        AND created_at >= $3::timestamptz AND created_at <= $4::timestamptz
    ) AS lab_orders_count,
    (
      SELECT COUNT(*)::int FROM stock_reservations
      WHERE organization_id = $1
        AND status = 'ACTIVE'
        AND (expires_at IS NULL OR expires_at > NOW())
        AND ($2::uuid IS NULL OR branch_id = $2)
        AND ($5::uuid[] IS NULL OR branch_id = ANY($5::uuid[]))
    ) AS active_reservations_count
`;

export const SELECT_REPORTS_BY_BRANCH_SQL = `
  SELECT
    b.id AS branch_id,
    b.code AS branch_code,
    b.name AS branch_name,
    COALESCE((
      SELECT SUM(GREATEST(0, COALESCE(i.amount_paid, 0) - COALESCE(i.amount_credited, 0))) FROM invoices i
      WHERE i.organization_id = b.organization_id AND i.branch_id = b.id
        AND i.status IN ('ISSUED', 'PARTIALLY_PAID', 'PAID')
        AND i.created_at >= $2::timestamptz AND i.created_at <= $3::timestamptz
    ), 0)::numeric(20,4)::text AS paid_revenue,
    COALESCE((
      SELECT SUM(e.amount) FROM expenses e
      WHERE e.organization_id = b.organization_id AND e.branch_id = b.id
        AND e.incurred_date >= $2::date AND e.incurred_date <= $3::date
    ), 0)::numeric(20,4)::text AS operating_expenses,
    (
      COALESCE((
        SELECT SUM(GREATEST(0, COALESCE(i.amount_paid, 0) - COALESCE(i.amount_credited, 0))) FROM invoices i
        WHERE i.organization_id = b.organization_id AND i.branch_id = b.id
          AND i.status IN ('ISSUED', 'PARTIALLY_PAID', 'PAID')
          AND i.created_at >= $2::timestamptz AND i.created_at <= $3::timestamptz
      ), 0)
      - COALESCE((
        SELECT SUM(e.amount) FROM expenses e
        WHERE e.organization_id = b.organization_id AND e.branch_id = b.id
          AND e.incurred_date >= $2::date AND e.incurred_date <= $3::date
      ), 0)
    )::numeric(20,4)::text AS net_margin,
    (
      SELECT COUNT(*)::int FROM encounters en
      WHERE en.organization_id = b.organization_id AND en.branch_id = b.id
        AND en.status <> 'VOIDED'::"EncounterStatus"
        AND en.created_at >= $2::timestamptz AND en.created_at <= $3::timestamptz
    ) AS encounters_count,
    (
      SELECT COUNT(*)::int FROM storefront_orders so
      WHERE so.organization_id = b.organization_id AND so.branch_id = b.id
        AND so.status <> 'CANCELLED'::"StorefrontOrderStatus"
        AND so.created_at >= $2::timestamptz AND so.created_at <= $3::timestamptz
    ) AS storefront_orders_count,
    (
      SELECT COUNT(*)::int FROM lab_orders lo
      WHERE lo.organization_id = b.organization_id AND lo.branch_id = b.id
        AND lo.status <> 'CANCELLED'::"LabOrderStatus"
        AND lo.created_at >= $2::timestamptz AND lo.created_at <= $3::timestamptz
    ) AS lab_orders_count
  FROM branches b
  WHERE b.organization_id = $1
    AND b.is_active = true
    AND b.deleted_at IS NULL
    AND ($4::uuid IS NULL OR b.id = $4)
    AND ($5::uuid[] IS NULL OR b.id = ANY($5::uuid[]))
  ORDER BY b.name ASC
`;

function buildInventoryValuationCoreSql(whereClause: string): string {
  return `
  SELECT
    w.id AS warehouse_id,
    w.name AS warehouse_name,
    pv.id AS product_variant_id,
    pv.sku,
    CASE
      WHEN NULLIF(TRIM(pv.name), '') IS NULL OR LOWER(TRIM(pv.name)) = LOWER(TRIM(p.name))
        THEN p.name
      ELSE p.name || ' — ' || pv.name
    END AS product_name,
    pv.base_unit,
    SUM(sb.quantity_on_hand)::numeric(20,4) AS quantity_on_hand_num,
    COALESCE((
      SELECT SUM(sr.quantity) FROM stock_reservations sr
      WHERE sr.organization_id = sb.organization_id
        AND sr.warehouse_id = sb.warehouse_id
        AND sr.product_variant_id = sb.product_variant_id
        AND sr.status = 'ACTIVE'
        AND (sr.expires_at IS NULL OR sr.expires_at > NOW())
    ), 0)::numeric(20,4) AS quantity_reserved_num,
    (
      SUM(sb.quantity_on_hand) - COALESCE((
        SELECT SUM(sr.quantity) FROM stock_reservations sr
        WHERE sr.organization_id = sb.organization_id
          AND sr.warehouse_id = sb.warehouse_id
          AND sr.product_variant_id = sb.product_variant_id
          AND sr.status = 'ACTIVE'
          AND (sr.expires_at IS NULL OR sr.expires_at > NOW())
      ), 0)
    )::numeric(20,4) AS quantity_available_num,
    pv.sell_price::numeric(20,4) AS unit_sell_price_num,
    (SUM(sb.quantity_on_hand) * pv.sell_price)::numeric(20,4) AS estimated_retail_value_num
  FROM stock_balances sb
  JOIN warehouses w ON w.id = sb.warehouse_id AND w.organization_id = sb.organization_id
  JOIN product_variants pv ON pv.id = sb.product_variant_id AND pv.organization_id = sb.organization_id
  JOIN products p ON p.id = pv.product_id AND p.organization_id = pv.organization_id
  WHERE w.deleted_at IS NULL
    AND p.deleted_at IS NULL
    AND pv.deleted_at IS NULL
    AND (${whereClause})
  GROUP BY sb.organization_id, sb.warehouse_id, sb.product_variant_id, w.id, w.name, pv.id, pv.sku, pv.name, pv.base_unit, pv.sell_price, p.name
  `;
}

export function buildSelectInventoryValuationSql(whereClause: string): string {
  return `
  SELECT
    warehouse_id,
    warehouse_name,
    product_variant_id,
    sku,
    product_name,
    base_unit,
    quantity_on_hand_num::text AS quantity_on_hand,
    quantity_reserved_num::text AS quantity_reserved,
    quantity_available_num::text AS quantity_available,
    unit_sell_price_num::text AS unit_sell_price,
    estimated_retail_value_num::text AS estimated_retail_value
  FROM (
    ${buildInventoryValuationCoreSql(whereClause)}
  ) AS inv_val
  ORDER BY warehouse_name ASC, product_name ASC, sku ASC
  `;
}

export function buildSelectInventoryValuationSummarySql(whereClause: string): string {
  return `
  SELECT
    COUNT(*)::int AS total_sku_count,
    COALESCE(SUM(quantity_on_hand_num), 0)::numeric(20,4)::text AS total_quantity_on_hand,
    COALESCE(SUM(quantity_reserved_num), 0)::numeric(20,4)::text AS total_quantity_reserved,
    COALESCE(SUM(quantity_available_num), 0)::numeric(20,4)::text AS total_quantity_available,
    COALESCE(SUM(estimated_retail_value_num), 0)::numeric(20,4)::text AS total_retail_value
  FROM (
    ${buildInventoryValuationCoreSql(whereClause)}
  ) AS inv_val
  `;
}

export const SELECT_INVENTORY_VALUATION_SQL = buildSelectInventoryValuationSql(
  `sb.organization_id = $1
    AND ($2::uuid IS NULL OR w.branch_id = $2)
    AND ($3::uuid[] IS NULL OR w.branch_id = ANY($3::uuid[]))`,
);

export const EXPORT_CSV_SELECT_LAB_ORDERS_SQL = `SELECT lo.order_number, p.name AS pet_name, lo.panel_name, lo.priority::text AS priority,
                  lo.status::text AS status, lo.created_at, lo.verified_at
           FROM lab_orders lo
           JOIN pets p ON p.id = lo.pet_id AND p.organization_id = lo.organization_id
           WHERE lo.organization_id = $1
             AND ($2::uuid IS NULL OR lo.branch_id = $2)
             AND ($3::uuid[] IS NULL OR lo.branch_id = ANY($3::uuid[]))
             AND ($4::timestamptz IS NULL OR lo.created_at >= $4::timestamptz)
             AND ($5::timestamptz IS NULL OR lo.created_at <= $5::timestamptz)
           ORDER BY lo.created_at DESC
           LIMIT 500`;

export const EXPORT_CSV_SELECT_STOREFRONT_ORDERS_SQL = `SELECT order_number, customer_name, customer_phone, status::text AS status,
                  delivery_method::text AS delivery_method, courier_provider::text AS courier_provider,
                  shipping_fee::text AS shipping_fee, total_amount::text AS total_amount, tracking_number, created_at
           FROM storefront_orders
           WHERE organization_id = $1
             AND ($2::uuid IS NULL OR branch_id = $2)
             AND ($3::uuid[] IS NULL OR branch_id = ANY($3::uuid[]))
             AND ($4::timestamptz IS NULL OR created_at >= $4::timestamptz)
             AND ($5::timestamptz IS NULL OR created_at <= $5::timestamptz)
           ORDER BY created_at DESC
           LIMIT 500`;
