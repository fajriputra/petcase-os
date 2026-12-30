export function buildListAiLogsSql(whereClause: string): string {
  return `SELECT al.*,
                 req_u.full_name AS requested_by_name,
                 rev_u.full_name AS reviewed_by_name
          FROM ai_assist_logs al
          LEFT JOIN users req_u ON req_u.id = al.requested_by_user_id
          LEFT JOIN users rev_u ON rev_u.id = al.reviewed_by_user_id
          WHERE ${whereClause}
          ORDER BY al.created_at DESC`;
}

export const CREATE_AI_DRAFT_INSERT_AI_ASSIST_LOGS_SQL = `INSERT INTO ai_assist_logs (
           id, organization_id, branch_id, assist_kind, target_resource_type, target_resource_id,
           input_summary, prompt_hash, draft_output, model_label, review_status, requested_by_user_id, created_at
         )
         VALUES (gen_random_uuid(), $1, $2, $3::"AiAssistKind", $4, $5, $6, $7, $8, $9, 'DRAFT', $10, NOW())
         RETURNING *`;

export const LOCK_AI_ASSIST_LOG_FOR_UPDATE_SQL = `SELECT id, review_status::text AS review_status
         FROM ai_assist_logs
         WHERE organization_id = $1 AND id = $2 AND branch_id = $3
         FOR UPDATE`;

export const REVIEW_AI_DRAFT_UPDATE_AI_ASSIST_LOGS_SQL = `UPDATE ai_assist_logs
         SET review_status = $3::"AiReviewStatus",
             reviewed_by_user_id = $4,
             reviewed_at = NOW(),
             review_notes = $5
         WHERE organization_id = $1
           AND id = $2
           AND branch_id = $6
           AND review_status = 'DRAFT'::"AiReviewStatus"
         RETURNING *`;

export const SELECT_USER_FULL_NAME_SQL = `SELECT full_name FROM users WHERE id = $1 LIMIT 1`;

export function buildListDemandForecastsSql(whereClause: string): string {
  return `SELECT df.*, w.name AS warehouse_name, p.name AS product_name, pv.sku
          FROM demand_forecasts df
          JOIN warehouses w ON w.id = df.warehouse_id AND w.organization_id = df.organization_id
          JOIN product_variants pv ON pv.id = df.product_variant_id AND pv.organization_id = df.organization_id
          JOIN products p ON p.id = pv.product_id AND p.organization_id = pv.organization_id
          WHERE ${whereClause}
          ORDER BY df.days_of_cover ASC, df.recommended_reorder_qty DESC, df.computed_at DESC`;
}

export const LIST_FORECAST_WAREHOUSES_SQL = `SELECT id, code, name
         FROM warehouses
         WHERE organization_id = $1
           AND (branch_id = $2 OR branch_id IS NULL)
           AND is_active = true
           AND deleted_at IS NULL
         ORDER BY name ASC
         LIMIT 200`;

/**
 * Agregasi saldo multi-batch per (warehouse_id, product_variant_id) SEBELUM digabungkan dengan
 * arus keluar konsumsi aktual (SALE, DISPENSING, CONSUMPTION), sehingga tidak pernah menduplikasi SKU
 * multi-batch dan tidak terdistorsi oleh TRANSFER_OUT, RETURN, WASTAGE, atau ADJUSTMENT.
 */
export const COMPUTE_DEMAND_FORECASTS_SELECT_STOCK_MOVEMENTS_SQL = `WITH aggregated_stock AS (
           SELECT
             sb.warehouse_id,
             sb.product_variant_id,
             SUM(sb.quantity_on_hand) AS current_stock
           FROM stock_balances sb
           JOIN warehouses w
             ON w.id = sb.warehouse_id
            AND w.organization_id = sb.organization_id
           WHERE sb.organization_id = $1
             AND (w.branch_id = $2 OR w.branch_id IS NULL)
             AND w.is_active = true
             AND w.deleted_at IS NULL
           GROUP BY sb.warehouse_id, sb.product_variant_id
         ),
         demand_outflows AS (
           SELECT
             sm.warehouse_id,
             sm.product_variant_id,
             SUM(ABS(sm.quantity_delta)) AS total_outflow
           FROM stock_movements sm
           JOIN warehouses w
             ON w.id = sm.warehouse_id
            AND w.organization_id = sm.organization_id
           WHERE sm.organization_id = $1
             AND (w.branch_id = $2 OR w.branch_id IS NULL)
             AND sm.quantity_delta < 0
             AND sm.movement_type IN (
               'SALE'::"StockMovementType",
               'DISPENSING'::"StockMovementType",
               'CONSUMPTION'::"StockMovementType"
             )
             AND sm.occurred_at >= NOW() - ($3::int * INTERVAL '1 day')
           GROUP BY sm.warehouse_id, sm.product_variant_id
         )
         SELECT
           a.warehouse_id,
           a.product_variant_id,
           a.current_stock::text AS current_stock,
           COALESCE(o.total_outflow, 0)::text AS total_outflow
         FROM aggregated_stock a
         LEFT JOIN demand_outflows o
           ON o.warehouse_id = a.warehouse_id
          AND o.product_variant_id = a.product_variant_id
         ORDER BY COALESCE(o.total_outflow, 0) DESC, a.current_stock ASC, a.warehouse_id ASC, a.product_variant_id ASC
         LIMIT 2000`;

export const COMPUTE_DEMAND_FORECASTS_DELETE_DEMAND_FORECASTS_SQL = `DELETE FROM demand_forecasts WHERE organization_id = $1 AND branch_id = $2`;

export const COMPUTE_DEMAND_FORECASTS_INSERT_DEMAND_FORECASTS_SQL = `INSERT INTO demand_forecasts (
             id, organization_id, branch_id, warehouse_id, product_variant_id,
             lookback_days, avg_daily_usage, current_stock, days_of_cover,
             recommended_reorder_qty, lead_time_days, computed_at
           )
           VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6::numeric, $7::numeric, $8::numeric, $9::numeric, $10, NOW())`;

export const COMPUTE_DEMAND_FORECASTS_SELECT_DEMAND_FORECASTS_SQL = `SELECT df.*, w.name AS warehouse_name, p.name AS product_name, pv.sku
         FROM demand_forecasts df
         JOIN warehouses w ON w.id = df.warehouse_id AND w.organization_id = df.organization_id
         JOIN product_variants pv ON pv.id = df.product_variant_id AND pv.organization_id = df.organization_id
         JOIN products p ON p.id = pv.product_id AND p.organization_id = pv.organization_id
         WHERE df.organization_id = $1 AND df.branch_id = $2
         ORDER BY df.days_of_cover ASC, df.recommended_reorder_qty DESC
         LIMIT 2000`;

export function buildListEdiMessagesSql(whereClause: string): string {
  return `SELECT em.*, s.name AS supplier_name, po.po_number
          FROM supplier_edi_messages em
          JOIN suppliers s ON s.id = em.supplier_id AND s.organization_id = em.organization_id
          LEFT JOIN purchase_orders po ON po.id = em.purchase_order_id AND po.organization_id = em.organization_id
          WHERE ${whereClause}
          ORDER BY em.created_at DESC`;
}

export const SELECT_ELIGIBLE_EDI_PURCHASE_ORDERS_SQL = `SELECT
           po.id,
           po.po_number,
           po.supplier_id,
           s.name AS supplier_name,
           po.status::text AS status,
           po.currency_code,
           po.total::text AS total,
           po.expected_at,
           po.created_at
         FROM purchase_orders po
         JOIN suppliers s ON s.id = po.supplier_id AND s.organization_id = po.organization_id
         WHERE po.organization_id = $1
           AND po.branch_id = $2
           AND po.status::text IN ('APPROVED', 'ORDERED', 'SENT_TO_SUPPLIER', 'PARTIALLY_RECEIVED', 'RECEIVED')
         ORDER BY po.created_at DESC
         LIMIT 200`;

export const SELECT_EDI_SUPPLIERS_SQL = `SELECT id, code, name
         FROM suppliers
         WHERE organization_id = $1
           AND is_active = true
           AND deleted_at IS NULL
         ORDER BY name ASC
         LIMIT 300`;

export const EXPORT_PURCHASE_ORDER_EDI_SELECT_PURCHASE_ORDERS_SQL = `SELECT po.id, po.branch_id, po.supplier_id, po.po_number, po.status::text AS status,
                po.currency_code, s.name AS supplier_name, s.code AS supplier_code
         FROM purchase_orders po
         JOIN suppliers s ON s.id = po.supplier_id AND s.organization_id = po.organization_id
         WHERE po.organization_id = $1 AND po.id = $2
         LIMIT 1`;

export const EXPORT_PURCHASE_ORDER_EDI_SELECT_PURCHASE_ORDER_LINES_SQL = `SELECT pol.quantity_ordered::text AS quantity, pol.unit_cost::text AS unit_cost,
                pv.sku, p.name AS product_name
         FROM purchase_order_lines pol
         JOIN product_variants pv ON pv.id = pol.product_variant_id AND pv.organization_id = pol.organization_id
         JOIN products p ON p.id = pv.product_id AND p.organization_id = pv.organization_id
         WHERE pol.organization_id = $1 AND pol.purchase_order_id = $2`;

export const EXPORT_PURCHASE_ORDER_EDI_INSERT_SUPPLIER_EDI_MESSAGES_SQL = `INSERT INTO supplier_edi_messages (
           id, organization_id, branch_id, supplier_id, purchase_order_id,
           direction, message_type, document_number, payload_json, status, created_by_user_id, created_at
         )
         VALUES (gen_random_uuid(), $1, $2, $3, $4, 'OUTBOUND', 'PO_OUTBOUND', $5, $6::jsonb, 'SENT', $7, NOW())
         RETURNING *`;

export const INGEST_SUPPLIER_EDI_SELECT_SUPPLIERS_SQL = `SELECT name FROM suppliers WHERE organization_id = $1 AND id = $2 AND deleted_at IS NULL LIMIT 1`;

export const SELECT_PO_FOR_EDI_LINK_SQL = `SELECT id, branch_id, supplier_id, po_number
         FROM purchase_orders
         WHERE organization_id = $1 AND id = $2
         LIMIT 1`;

export const CHECK_DUPLICATE_EDI_DOC_SQL = `SELECT id
         FROM supplier_edi_messages
         WHERE organization_id = $1
           AND branch_id = $2
           AND LOWER(document_number) = LOWER($3)
           AND ($4::uuid IS NULL OR id <> $4::uuid)
         LIMIT 1`;

export const INGEST_SUPPLIER_EDI_INSERT_SUPPLIER_EDI_MESSAGES_SQL = `INSERT INTO supplier_edi_messages (
           id, organization_id, branch_id, supplier_id, purchase_order_id,
           direction, message_type, document_number, payload_json, status, created_by_user_id, created_at
         )
         VALUES (gen_random_uuid(), $1, $2, $3, $4, 'INBOUND', $5::"EdiMessageType", $6, $7::jsonb, 'RECEIVED', $8, NOW())
         RETURNING *`;

export const LOCK_EDI_MESSAGE_FOR_UPDATE_SQL = `SELECT *
         FROM supplier_edi_messages
         WHERE organization_id = $1 AND branch_id = $2 AND id = $3
         FOR UPDATE`;

export const UPDATE_SUPPLIER_EDI_MESSAGE_SQL = `UPDATE supplier_edi_messages
         SET supplier_id = $4,
             purchase_order_id = $5,
             message_type = $6::"EdiMessageType",
             document_number = $7,
             status = $8,
             payload_json = $9::jsonb
         WHERE organization_id = $1 AND branch_id = $2 AND id = $3
         RETURNING *`;

export const DELETE_SUPPLIER_EDI_MESSAGE_SQL = `DELETE FROM supplier_edi_messages
         WHERE organization_id = $1 AND branch_id = $2 AND id = $3`;
