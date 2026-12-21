export const LIST_AI_LOGS_SELECT_AI_ASSIST_LOGS_SQL = `SELECT * FROM ai_assist_logs WHERE organization_id = $1 AND branch_id = $2 ORDER BY created_at DESC LIMIT 80`;

export const CREATE_AI_DRAFT_INSERT_AI_ASSIST_LOGS_SQL = `INSERT INTO ai_assist_logs (
           id, organization_id, branch_id, assist_kind, target_resource_type, target_resource_id,
           input_summary, prompt_hash, draft_output, model_label, review_status, requested_by_user_id, created_at
         )
         VALUES (gen_random_uuid(), $1, $2, $3::"AiAssistKind", $4, $5, $6, $7, $8, $9, 'DRAFT', $10, NOW())
         RETURNING *`;

export const REVIEW_AI_DRAFT_UPDATE_AI_ASSIST_LOGS_SQL = `UPDATE ai_assist_logs
         SET review_status = $3::"AiReviewStatus",
             reviewed_by_user_id = $4,
             reviewed_at = NOW(),
             review_notes = $5
         WHERE organization_id = $1 AND id = $2 AND branch_id = $6
         RETURNING *`;

export const LIST_DEMAND_FORECASTS_SELECT_DEMAND_FORECASTS_SQL = `SELECT df.*, w.name AS warehouse_name, p.name AS product_name, pv.sku
         FROM demand_forecasts df
         JOIN warehouses w ON w.id = df.warehouse_id AND w.organization_id = df.organization_id
         JOIN product_variants pv ON pv.id = df.product_variant_id AND pv.organization_id = df.organization_id
         JOIN products p ON p.id = pv.product_id AND p.organization_id = pv.organization_id
         WHERE df.organization_id = $1 AND df.branch_id = $2
         ORDER BY df.computed_at DESC, df.days_of_cover ASC
         LIMIT 100`;

export const COMPUTE_DEMAND_FORECASTS_SELECT_STOCK_MOVEMENTS_SQL = `SELECT
           sb.warehouse_id,
           sb.product_variant_id,
           sb.quantity_on_hand::text AS current_stock,
           COALESCE((
             SELECT SUM(ABS(sm.quantity_delta))
             FROM stock_movements sm
             WHERE sm.organization_id = sb.organization_id
               AND sm.warehouse_id = sb.warehouse_id
               AND sm.product_variant_id = sb.product_variant_id
               AND sm.quantity_delta < 0
               AND sm.created_at >= NOW() - ($3::int * INTERVAL '1 day')
           ), 0)::text AS total_outflow
         FROM stock_balances sb
         JOIN warehouses w ON w.id = sb.warehouse_id AND w.organization_id = sb.organization_id
         WHERE sb.organization_id = $1 AND (w.branch_id = $2 OR w.branch_id IS NULL)
         LIMIT 100`;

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
         ORDER BY df.days_of_cover ASC
         LIMIT 100`;

export const LIST_EDI_MESSAGES_SELECT_SUPPLIER_EDI_MESSAGES_SQL = `SELECT em.*, s.name AS supplier_name
         FROM supplier_edi_messages em
         JOIN suppliers s ON s.id = em.supplier_id AND s.organization_id = em.organization_id
         WHERE em.organization_id = $1 AND em.branch_id = $2
         ORDER BY em.created_at DESC
         LIMIT 80`;

export const EXPORT_PURCHASE_ORDER_EDI_SELECT_PURCHASE_ORDERS_SQL = `SELECT po.*, s.name AS supplier_name, s.code AS supplier_code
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

export const INGEST_SUPPLIER_EDI_SELECT_SUPPLIERS_SQL = `SELECT name FROM suppliers WHERE organization_id = $1 AND id = $2 LIMIT 1`;

export const INGEST_SUPPLIER_EDI_INSERT_SUPPLIER_EDI_MESSAGES_SQL = `INSERT INTO supplier_edi_messages (
           id, organization_id, branch_id, supplier_id, purchase_order_id,
           direction, message_type, document_number, payload_json, status, created_by_user_id, created_at
         )
         VALUES (gen_random_uuid(), $1, $2, $3, $4, 'INBOUND', $5::"EdiMessageType", $6, $7::jsonb, 'RECEIVED', $8, NOW())
         RETURNING *`;
