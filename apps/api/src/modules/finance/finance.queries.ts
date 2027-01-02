export const LIST_CASH_SESSIONS_SELECT_CASH_SESSIONS_SQL = `
  SELECT id, organization_id, branch_id, session_number, business_date, currency_code,
         status, opening_balance::text, expected_close_amount::text, counted_close_amount::text,
         variance_amount::text, variance_note, opened_at, closed_at, version
  FROM cash_sessions
  WHERE organization_id = $1 AND branch_id = $2
  ORDER BY opened_at DESC LIMIT 50
`;

export const OPEN_CASH_SESSION_SELECT_CASH_SESSIONS_SQL = `
  SELECT id FROM cash_sessions
  WHERE organization_id = $1 AND branch_id = $2 AND status = 'OPEN'
  LIMIT 1
  FOR SHARE
`;

export const OPEN_CASH_SESSION_INSERT_CASH_SESSIONS_SQL = `
  INSERT INTO cash_sessions (
    id, organization_id, branch_id, session_number, business_date, currency_code,
    status, opening_balance, opened_by_user_id, opened_at, version, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4::date, $5,
    'OPEN', $6::numeric(20,4), $7, NOW(), 1, NOW(), NOW()
  )
  RETURNING id, session_number, business_date, currency_code, status,
            opening_balance::text, opened_at, version
`;

export const OPEN_CASH_SESSION_INSERT_CASH_MOVEMENTS_SQL = `
  INSERT INTO cash_movements (
    id, organization_id, cash_session_id, movement_type, amount_delta,
    notes, actor_user_id, occurred_at
  )
  VALUES (gen_random_uuid(), $1, $2, 'OPENING_FLOAT', $3::numeric(20,4), 'Modal awal laci kas', $4, NOW())
`;

export const ADD_CASH_MOVEMENT_SELECT_CASH_SESSIONS_SQL = `SELECT branch_id, status FROM cash_sessions WHERE id = $1 AND organization_id = $2 FOR UPDATE`;

export const ADD_CASH_MOVEMENT_INSERT_CASH_MOVEMENTS_SQL = `
  INSERT INTO cash_movements (
    id, organization_id, cash_session_id, movement_type, amount_delta,
    notes, actor_user_id, occurred_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3::"CashMovementType", $4::numeric(20,4), $5, $6, NOW())
  RETURNING id, amount_delta::text, occurred_at
`;

export const CLOSE_CASH_SESSION_SELECT_CASH_SESSIONS_SQL = `
  SELECT id, branch_id, session_number, business_date, currency_code, status,
         opening_balance::text, opened_at, version
  FROM cash_sessions WHERE id = $1 AND organization_id = $2 FOR UPDATE
`;

export const CLOSE_CASH_SESSION_SELECT_CASH_MOVEMENTS_SQL = `
  SELECT COALESCE(SUM(amount_delta), 0)::numeric(20,4)::text AS expected,
         ($3::numeric(20,4) - COALESCE(SUM(amount_delta), 0))::numeric(20,4)::text AS variance
  FROM cash_movements
  WHERE organization_id = $1 AND cash_session_id = $2
`;

export const CLOSE_CASH_SESSION_UPDATE_CASH_SESSIONS_SQL = `
  UPDATE cash_sessions
  SET status = 'CLOSED',
      expected_close_amount = $3::numeric(20,4),
      counted_close_amount = $4::numeric(20,4),
      variance_amount = $5::numeric(20,4),
      variance_note = $6,
      closed_by_user_id = $7,
      closed_at = NOW(),
      version = version + 1,
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
  RETURNING closed_at, version
`;

export const CREATE_INVOICE_INSERT_INVOICES_SQL = `
  INSERT INTO invoices (
    id, organization_id, branch_id, customer_id, invoice_number, currency_code,
    exchange_rate, subtotal, tax_total, discount_total, grand_total,
    amount_paid, amount_credited, status, version, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, $5,
    1, 0, 0, 0, 0,
    0, 0, 'DRAFT', 1, NOW(), NOW()
  )
  RETURNING id
`;

export const FIND_BRANCH_CURRENCY_CODE_SQL = `
  SELECT COALESCE(NULLIF(TRIM(b.currency_code), ''), NULLIF(TRIM(o.currency_code), ''), 'IDR') AS currency_code
  FROM branches b
  JOIN organizations o ON o.id = b.organization_id
  WHERE b.id = $1::uuid AND o.id = $2::uuid AND b.deleted_at IS NULL AND o.deleted_at IS NULL
  LIMIT 1
`;

export const VERIFY_ACTIVE_CUSTOMER_IN_ORG_SQL = `
  SELECT id, is_active
  FROM customers
  WHERE id = $1::uuid AND organization_id = $2::uuid AND deleted_at IS NULL
  LIMIT 1
`;

export const VERIFY_CREDIT_NOTE_FOR_REFUND_SQL = `
  SELECT id, branch_id, status::text AS status
  FROM credit_notes
  WHERE id = $1::uuid AND organization_id = $2::uuid
  LIMIT 1
`;

export const CREATE_INVOICE_SELECT_TAX_RATES_SQL = `
  SELECT id,
         rate_percent::text AS rate_percent,
         is_inclusive,
         is_active,
         (effective_from <= CURRENT_DATE AND (effective_until IS NULL OR effective_until >= CURRENT_DATE)) AS is_effective
  FROM tax_rates
  WHERE id = $1::uuid AND organization_id = $2::uuid
  LIMIT 1
`;

export const CREATE_INVOICE_INSERT_INVOICE_LINES_SQL = `
  INSERT INTO invoice_lines (
    id, organization_id, invoice_id, description, quantity, unit_price,
    discount_amount, tax_rate_id, tax_amount, line_total,
    source_type, source_id, is_active_claim, created_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4::numeric(20,6), $5::numeric(20,4),
    $6::numeric(20,4), $7::uuid, $8::numeric(20,4), $9::numeric(20,4),
    $10, $11, true, NOW()
  )
`;

export const CREATE_INVOICE_UPDATE_INVOICES_SQL = `
  UPDATE invoices
  SET subtotal = $3::numeric(20,4),
      discount_total = $4::numeric(20,4),
      tax_total = $5::numeric(20,4),
      grand_total = $6::numeric(20,4),
      updated_at = NOW()
  WHERE id = $2 AND organization_id = $1
`;

export const ISSUE_INVOICE_SELECT_INVOICES_SQL = `SELECT branch_id, status, version FROM invoices WHERE id = $1 AND organization_id = $2 FOR UPDATE`;

export const ISSUE_INVOICE_UPDATE_INVOICES_SQL = `
  UPDATE invoices
  SET invoice_number = $3, status = 'ISSUED', issued_at = NOW(),
      issued_by_user_id = $4, version = version + 1, updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const VOID_INVOICE_SELECT_INVOICES_SQL = `
  SELECT branch_id,
         status,
         (amount_paid > 0) AS has_payments,
         (amount_credited > 0) AS has_credits,
         EXISTS (
           SELECT 1
           FROM payment_allocations pa
           JOIN payments p
             ON p.id = pa.payment_id AND p.organization_id = pa.organization_id
           WHERE pa.organization_id = invoices.organization_id
             AND pa.invoice_id = invoices.id
             AND p.status IN ('PENDING', 'SUCCEEDED')
         ) AS has_pending_payments,
         version
  FROM invoices WHERE id = $1 AND organization_id = $2 FOR UPDATE
`;

export const VOID_INVOICE_UPDATE_INVOICES_SQL = `
  UPDATE invoices
  SET status = 'VOIDED', voided_at = NOW(), voided_by_user_id = $3,
      void_reason = $4, version = version + 1, updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const VOID_INVOICE_UPDATE_INVOICE_LINES_SQL = `
  UPDATE invoice_lines
  SET is_active_claim = false
  WHERE organization_id = $1 AND invoice_id = $2
`;

export const CREATE_PAYMENT_SELECT_UNNEST_SQL = `
  SELECT (SUM(val::numeric(20,4)) > $1::numeric(20,4)) AS over
  FROM UNNEST($2::text[]) AS val
`;

export const CREATE_PAYMENT_INSERT_PAYMENTS_SQL = `
  INSERT INTO payments (
    id, organization_id, branch_id, cash_session_id, payment_method, qris_mode,
    provider, provider_ref, qr_string, proof_file_asset_id, currency_code,
    exchange_rate, amount, status, received_by_user_id, succeeded_at,
    created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4::"PaymentMethod", $5::"QrisMode",
    $6, $7, $8, $9, $10,
    1, $11::numeric(20,4), $12::"PaymentStatus", $13, $14,
    NOW(), NOW()
  )
  RETURNING id, succeeded_at, created_at
`;

export const CREATE_PAYMENT_INSERT_PAYMENT_ALLOCATIONS_SQL = `
  INSERT INTO payment_allocations (
    id, organization_id, payment_id, invoice_id, amount, created_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4::numeric(20,4), NOW())
`;

export const CREATE_PAYMENT_INSERT_CASH_MOVEMENTS_SQL = `
  INSERT INTO cash_movements (
    id, organization_id, cash_session_id, movement_type, amount_delta,
    reference_type, reference_id, notes, actor_user_id, occurred_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, 'SALE_PAYMENT', $3::numeric(20,4),
    'PAYMENT', $4, 'Pembayaran tunai kasir', $5, NOW()
  )
`;

export const HANDLE_INBOUND_PAYMENT_WEBHOOK_SELECT_ORGANIZATIONS_SQL = `SELECT id FROM organizations WHERE deleted_at IS NULL ORDER BY created_at DESC`;

export const HANDLE_INBOUND_PAYMENT_WEBHOOK_SELECT_PAYMENT_WEBHOOK_EVENTS_SQL = `
  SELECT id FROM payment_webhook_events
  WHERE organization_id = $1 AND provider = $2 AND provider_event_id = $3 LIMIT 1
`;

export const HANDLE_INBOUND_PAYMENT_WEBHOOK_SELECT_PAYMENTS_SQL = `
  SELECT id, branch_id, amount::text, status FROM payments
  WHERE organization_id = $1 AND provider_ref = $2 FOR UPDATE
`;

export const HANDLE_INBOUND_PAYMENT_WEBHOOK_MARK_PAYMENT_FAILED_SQL = `
  UPDATE payments SET status = 'FAILED', updated_at = NOW()
  WHERE id = $1 AND organization_id = $2 AND status = 'PENDING'
`;

export const VERIFY_WAREHOUSE_FOR_POS_BRANCH_SQL = `
  SELECT id FROM warehouses
  WHERE id = $1 AND organization_id = $2 AND branch_id = $3 AND is_active = true
  LIMIT 1
`;

export const HANDLE_INBOUND_PAYMENT_WEBHOOK_INSERT_PAYMENT_WEBHOOK_EVENTS_SQL = `
  INSERT INTO payment_webhook_events (
    id, organization_id, provider, provider_event_id, event_type,
    signature_valid, payload_hash, raw_payload_sanitized, status,
    received_at, processed_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4,
    true, $5, $6::jsonb, 'PROCESSED', NOW(), NOW()
  )
  ON CONFLICT (provider, provider_event_id) DO NOTHING
  RETURNING id
`;

export const HANDLE_INBOUND_PAYMENT_WEBHOOK_UPDATE_PAYMENTS_SQL = `
  UPDATE payments SET status = 'SUCCEEDED', succeeded_at = NOW(), updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const ISSUE_CREDIT_NOTE_SELECT_INVOICES_SQL = `
  SELECT branch_id, status, customer_id, currency_code,
         ((amount_credited + $3::numeric(20,4)) > grand_total) AS exceeds
  FROM invoices WHERE id = $1 AND organization_id = $2 FOR UPDATE
`;

export const ISSUE_CREDIT_NOTE_INSERT_CREDIT_NOTES_SQL = `
  INSERT INTO credit_notes (
    id, organization_id, branch_id, invoice_id, customer_id, credit_note_number,
    currency_code, subtotal, tax_total, grand_total, reason, status,
    issued_by_user_id, issued_at, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, $5,
    $6, $7::numeric(20,4), 0, $7::numeric(20,4), $8, 'ISSUED',
    $9, NOW(), NOW(), NOW()
  )
  RETURNING id
`;

export const ISSUE_CREDIT_NOTE_UPDATE_INVOICES_SQL = `
  UPDATE invoices
  SET amount_credited = amount_credited + $3::numeric(20,4), version = version + 1, updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const CREATE_REFUND_SELECT_PAYMENTS_SQL = `
  SELECT branch_id, payment_method, currency_code, amount::text, status
  FROM payments WHERE id = $1 AND organization_id = $2 FOR UPDATE
`;

export const CREATE_REFUND_SELECT_REFUNDS_SQL = `
  SELECT ((COALESCE(SUM(amount), 0) + $3::numeric(20,4)) > $4::numeric(20,4)) AS exceeds
  FROM refunds
  WHERE organization_id = $1 AND payment_id = $2
    AND status NOT IN ('REJECTED', 'FAILED')
`;

export const CREATE_REFUND_INSERT_REFUNDS_SQL = `
  INSERT INTO refunds (
    id, organization_id, branch_id, payment_id, credit_note_id, currency_code,
    amount, reason, status, requested_by_user_id, processed_at, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, $5,
    $6::numeric(20,4), $7, 'SUCCEEDED', $8, NOW(), NOW(), NOW()
  )
  RETURNING id
`;

export const CREATE_REFUND_INSERT_CASH_MOVEMENTS_SQL = `
  INSERT INTO cash_movements (
    id, organization_id, cash_session_id, movement_type, amount_delta,
    reference_type, reference_id, notes, actor_user_id, occurred_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, 'REFUND_PAYOUT', (-$3::numeric(20,4)),
    'REFUND', $4, $5, $6, NOW()
  )
`;

export const COMPLETE_POS_SALE_SELECT_PRODUCT_VARIANTS_SQL = `
  SELECT
    CASE
      WHEN LOWER(TRIM(pv.name)) IN ('standar', 'standard', 'default')
        OR LOWER(TRIM(pv.name)) = LOWER(TRIM(p.name))
      THEN p.name
      ELSE p.name || ' — ' || pv.name
    END AS name,
    pv.sell_price::text AS sell_price,
    tr.id AS tax_rate_id,
    tr.rate_percent::text AS tax_rate_percent,
    tr.is_inclusive AS tax_is_inclusive
  FROM product_variants pv
  JOIN products p
    ON p.id = pv.product_id
   AND p.organization_id = pv.organization_id
  LEFT JOIN tax_rates tr
    ON tr.id = pv.tax_rate_id
   AND tr.organization_id = pv.organization_id
   AND tr.is_active = true
   AND tr.effective_from <= CURRENT_DATE
   AND (tr.effective_until IS NULL OR tr.effective_until >= CURRENT_DATE)
  WHERE pv.id = $1
    AND pv.organization_id = $2
    AND pv.is_active = true
    AND pv.deleted_at IS NULL
    AND p.deleted_at IS NULL
  LIMIT 1
`;

export function buildCountSalesSql(whereClause: string): string {
  return `
  SELECT COUNT(*)::int AS total
  FROM sales s
  LEFT JOIN customers cust
    ON cust.id = s.customer_id AND cust.organization_id = s.organization_id
  WHERE ${whereClause}
`;
}

export function buildListSalesSql(whereClause: string, limitClause = 'LIMIT 100'): string {
  return `
  SELECT s.id
  FROM sales s
  LEFT JOIN customers cust
    ON cust.id = s.customer_id AND cust.organization_id = s.organization_id
  WHERE ${whereClause}
  ORDER BY s.created_at DESC
  ${limitClause}
`;
}

export const LOAD_SALE_BY_ID_SQL = `
  SELECT
    s.id,
    s.branch_id,
    s.customer_id,
    s.cash_session_id,
    s.invoice_id,
    s.sale_number,
    s.status::text AS status,
    s.currency_code,
    s.subtotal::text,
    s.discount_total::text,
    s.tax_total::text,
    s.grand_total::text,
    o.name AS org_name,
    org_logo_fa.object_key AS org_logo_object_key,
    COALESCE(org_logo_fa.verified_mime_type, org_logo_fa.declared_mime_type) AS org_logo_mime_type,
    b.name AS branch_name,
    b.code AS branch_code,
    b.address AS branch_address,
    b.phone AS branch_phone,
    cashier.full_name AS cashier_name,
    cust.full_name AS customer_name,
    latest_pay.payment_method,
    latest_voucher.voucher_code,
    s.completed_at,
    s.version,
    s.created_at
  FROM sales s
  JOIN organizations o ON o.id = s.organization_id
  LEFT JOIN file_assets org_logo_fa
    ON org_logo_fa.id = o.logo_file_asset_id
   AND org_logo_fa.organization_id = o.id
   AND org_logo_fa.owner_resource_type = 'ORGANIZATION'
   AND org_logo_fa.deleted_at IS NULL
   AND org_logo_fa.upload_status = 'READY'
  JOIN branches b ON b.id = s.branch_id AND b.organization_id = s.organization_id
  LEFT JOIN users cashier ON cashier.id = s.cashier_user_id
  LEFT JOIN customers cust ON cust.id = s.customer_id AND cust.organization_id = s.organization_id
  LEFT JOIN LATERAL (
    SELECT p.payment_method::text AS payment_method
    FROM payment_allocations pa
    JOIN payments p
      ON p.id = pa.payment_id AND p.organization_id = pa.organization_id
    WHERE pa.organization_id = s.organization_id
      AND s.invoice_id IS NOT NULL
      AND pa.invoice_id = s.invoice_id
    ORDER BY p.created_at DESC
    LIMIT 1
  ) latest_pay ON true
  LEFT JOIN LATERAL (
    SELECT pv.code AS voucher_code
    FROM voucher_redemptions vr
    JOIN promo_vouchers pv
      ON pv.id = vr.voucher_id AND pv.organization_id = vr.organization_id
    WHERE vr.organization_id = s.organization_id
      AND vr.sale_id = s.id
    ORDER BY vr.redeemed_at DESC
    LIMIT 1
  ) latest_voucher ON true
  WHERE s.id = $1 AND s.organization_id = $2
  LIMIT 1
`;

export const LOAD_SALE_LINES_SQL = `
  SELECT id, product_variant_id, description, quantity::text, unit_price::text, line_total::text
  FROM sale_lines
  WHERE organization_id = $1 AND sale_id = $2
  ORDER BY created_at ASC
`;

export const SELECT_POS_FEFO_STOCK_BALANCES_SQL = `
  SELECT
    sb.batch_id,
    sb.quantity_on_hand::numeric(20,6)::text AS quantity_on_hand,
    to_char(pb.expires_at, 'YYYY-MM-DD') AS expires_date,
    pb.created_at AS batch_created_at
  FROM stock_balances sb
  LEFT JOIN product_batches pb
    ON pb.id = sb.batch_id
   AND pb.organization_id = sb.organization_id
   AND pb.warehouse_id = sb.warehouse_id
   AND pb.product_variant_id = sb.product_variant_id
  WHERE sb.organization_id = $1
    AND sb.warehouse_id = $2
    AND sb.product_variant_id = $3
    AND sb.quantity_on_hand > 0
    AND (
      sb.batch_id IS NULL
      OR (
        pb.id IS NOT NULL
        AND pb.is_recalled = false
        AND (pb.expires_at IS NULL OR pb.expires_at >= CURRENT_DATE)
      )
    )
  ORDER BY sb.batch_id ASC NULLS FIRST
  FOR UPDATE OF sb
`;

export const COMPLETE_POS_SALE_SELECT_UNNEST_SQL = `
  SELECT SUM(val::numeric(20,4))::numeric(20,4)::text AS subtotal
  FROM UNNEST($1::text[]) AS val
`;

export const COMPLETE_POS_SALE_SELECT_SQL = `SELECT GREATEST(0, $1::numeric(20,4) - $2::numeric(20,4))::numeric(20,4)::text AS grand`;

export const COMPLETE_POS_SALE_INSERT_INVOICES_SQL = `
  INSERT INTO invoices (
    id, organization_id, branch_id, customer_id, invoice_number, currency_code,
    exchange_rate, subtotal, tax_total, discount_total, grand_total,
    amount_paid, amount_credited, status, issued_at, issued_by_user_id,
    version, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, $5,
    1, $6::numeric(20,4), $7::numeric(20,4), $8::numeric(20,4), $9::numeric(20,4),
    $9::numeric(20,4), 0, 'PAID', NOW(), $10,
    1, NOW(), NOW()
  )
  RETURNING id
`;

export const COMPLETE_POS_SALE_INSERT_SALES_SQL = `
  INSERT INTO sales (
    id, organization_id, branch_id, customer_id, cash_session_id, invoice_id,
    sale_number, status, currency_code, subtotal, discount_total, tax_total,
    grand_total, cashier_user_id, completed_at, version, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, $5,
    $6, 'COMPLETED', $7, $8::numeric(20,4), $9::numeric(20,4), $10::numeric(20,4),
    $11::numeric(20,4), $12, NOW(), 1, NOW(), NOW()
  )
  RETURNING id, completed_at, created_at
`;

export const COMPLETE_POS_SALE_INSERT_SALE_LINES_SQL = `
  INSERT INTO sale_lines (
    id, organization_id, sale_id, product_variant_id, description,
    quantity, unit_price, discount_amount, tax_amount, line_total, created_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4,
    $5::numeric(20,6), $6::numeric(20,4), $7::numeric(20,4), $8::numeric(20,4), $9::numeric(20,4), NOW()
  )
  RETURNING id
`;

export const COMPLETE_POS_SALE_INSERT_INVOICE_LINES_SQL = `
  INSERT INTO invoice_lines (
    id, organization_id, invoice_id, description, quantity, unit_price,
    discount_amount, tax_rate_id, tax_amount, line_total, source_type, source_id,
    is_active_claim, created_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4::numeric(20,6), $5::numeric(20,4),
    $6::numeric(20,4), $7::uuid, $8::numeric(20,4), $9::numeric(20,4), 'SALE_LINE', $10, true, NOW()
  )
`;

export const COMPLETE_POS_SALE_INSERT_PAYMENTS_SQL = `
  INSERT INTO payments (
    id, organization_id, branch_id, cash_session_id, payment_method, qris_mode,
    provider, currency_code, exchange_rate, amount, status, received_by_user_id,
    succeeded_at, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4::"PaymentMethod", $5::"QrisMode",
    'MANUAL', $6, 1, $7::numeric(20,4), 'SUCCEEDED', $8, NOW(), NOW(), NOW()
  )
  RETURNING id
`;

export const COMPLETE_POS_SALE_INSERT_CASH_MOVEMENTS_SQL = `
  INSERT INTO cash_movements (
    id, organization_id, cash_session_id, movement_type, amount_delta,
    reference_type, reference_id, notes, actor_user_id, occurred_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, 'SALE_PAYMENT', $3::numeric(20,4),
    'SALE', $4, $5, $6, NOW()
  )
`;

export const COMPLETE_POS_SALE_UPDATE_PROMO_VOUCHERS_SQL = `
  UPDATE promo_vouchers SET usage_count = usage_count + 1, version = version + 1, updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const COMPLETE_POS_SALE_INSERT_VOUCHER_REDEMPTIONS_SQL = `
  INSERT INTO voucher_redemptions (
    id, organization_id, voucher_id, customer_id, invoice_id, sale_id,
    discount_applied, redeemed_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6::numeric(20,4), NOW())
`;

export const COMPLETE_POS_SALE_SELECT_LOYALTY_PROGRAMS_SQL = `
  SELECT FLOOR(($2::numeric(20,4) / NULLIF(currency_unit_amount, 0)) * points_per_currency_unit)::int AS points_earned
  FROM loyalty_programs
  WHERE organization_id = $1 AND is_active = true LIMIT 1
`;

export const COMPLETE_POS_SALE_UPDATE_CUSTOMERS_SQL = `
  UPDATE customers
  SET loyalty_points_balance = loyalty_points_balance + $3, updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
  RETURNING loyalty_points_balance
`;

export const COMPLETE_POS_SALE_INSERT_LOYALTY_POINT_LEDGERS_SQL = `
  INSERT INTO loyalty_point_ledgers (
    id, organization_id, branch_id, customer_id, entry_type, points_delta,
    balance_after, reference_type, reference_id, notes, actor_user_id, occurred_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, 'EARN', $4,
    $5, 'SALE', $6, $7, $8, NOW()
  )
`;

export function buildListExpensesSql(whereClause: string): string {
  return `
  SELECT e.id, e.branch_id, e.coa_account_id,
         ga.code AS coa_account_code, ga.name AS coa_account_name,
         e.category, e.description, e.currency_code, e.amount::text,
         e.incurred_date, e.vendor_name, e.created_at,
         gl.entry_number AS journal_entry_number,
         (gl.id IS NOT NULL) AS is_posted_to_gl
  FROM expenses e
  LEFT JOIN gl_accounts ga
    ON ga.id = e.coa_account_id AND ga.organization_id = e.organization_id
  LEFT JOIN LATERAL (
    SELECT ge.id, ge.entry_number
    FROM gl_journal_entries ge
    WHERE ge.organization_id = e.organization_id
      AND ge.source_type = 'EXPENSE'
      AND ge.source_id = e.id::text
      AND ge.status IN ('DRAFT', 'POSTED')
    ORDER BY ge.created_at DESC
    LIMIT 1
  ) gl ON true
  WHERE ${whereClause}
  ORDER BY e.incurred_date DESC, e.created_at DESC
`;
}

export const LOAD_EXPENSE_BY_ID_SQL = `
  SELECT e.id, e.branch_id, e.coa_account_id,
         ga.code AS coa_account_code, ga.name AS coa_account_name,
         e.category, e.description, e.currency_code, e.amount::text,
         e.incurred_date, e.vendor_name, e.created_at,
         gl.entry_number AS journal_entry_number,
         (gl.id IS NOT NULL) AS is_posted_to_gl
  FROM expenses e
  LEFT JOIN gl_accounts ga
    ON ga.id = e.coa_account_id AND ga.organization_id = e.organization_id
  LEFT JOIN LATERAL (
    SELECT ge.id, ge.entry_number
    FROM gl_journal_entries ge
    WHERE ge.organization_id = e.organization_id
      AND ge.source_type = 'EXPENSE'
      AND ge.source_id = e.id::text
      AND ge.status IN ('DRAFT', 'POSTED')
    ORDER BY ge.created_at DESC
    LIMIT 1
  ) gl ON true
  WHERE e.id = $1 AND e.organization_id = $2
  LIMIT 1
`;

export const FIND_BRANCH_TIMEZONE_SQL = `
  SELECT COALESCE(b.timezone, o.timezone, 'Asia/Jakarta') AS tz
  FROM branches b
  JOIN organizations o ON o.id = b.organization_id
  WHERE b.id = $1::uuid AND o.id = $2::uuid
  LIMIT 1
`;

export const FIND_CLOSED_GL_PERIOD_FOR_DATE_SQL = `
  SELECT period_code, status::text AS status
  FROM gl_periods
  WHERE organization_id = $1::uuid
    AND $2::date >= starts_on
    AND $2::date <= ends_on
    AND status IN ('CLOSED', 'LOCKED')
  LIMIT 1
`;

export const VERIFY_EXPENSE_COA_ACCOUNT_SQL = `
  SELECT id, account_type::text AS account_type, is_active
  FROM gl_accounts
  WHERE id = $1::uuid AND organization_id = $2::uuid
  LIMIT 1
`;

export const SELECT_EXPENSE_FOR_UPDATE_SQL = `
  SELECT id, branch_id, coa_account_id, category, description, amount::text,
         incurred_date, vendor_name
  FROM expenses
  WHERE id = $1::uuid AND organization_id = $2::uuid
  FOR UPDATE
`;

export const FIND_ACTIVE_GL_JOURNAL_FOR_EXPENSE_SQL = `
  SELECT id, entry_number, status::text AS status
  FROM gl_journal_entries
  WHERE organization_id = $1::uuid
    AND source_type = 'EXPENSE'
    AND source_id = $2::text
    AND status IN ('DRAFT', 'POSTED')
  ORDER BY created_at DESC
  LIMIT 1
`;

export const UPDATE_EXPENSE_SQL = `
  UPDATE expenses
  SET coa_account_id = $3::uuid,
      category = $4,
      description = $5,
      amount = $6::numeric(20,4),
      incurred_date = $7::date,
      vendor_name = $8,
      updated_at = NOW()
  WHERE id = $1::uuid AND organization_id = $2::uuid
`;

export const DELETE_EXPENSE_SQL = `
  DELETE FROM expenses
  WHERE id = $1::uuid AND organization_id = $2::uuid
`;

export const CREATE_EXPENSE_INSERT_EXPENSES_SQL = `
  INSERT INTO expenses (
    id, organization_id, branch_id, coa_account_id, category, description, currency_code,
    amount, incurred_date, vendor_name, recorded_by_user_id, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $9::uuid, $3, $4, $10,
    $5::numeric(20,4), $6::date, $7, $8, NOW(), NOW()
  )
  RETURNING id, branch_id, coa_account_id, category, description, currency_code, amount::text,
            incurred_date, vendor_name, created_at
`;

export const CHECK_ORG_LOYALTY_ENTITLEMENT_SQL = `
  SELECT is_enabled
  FROM organization_entitlements
  WHERE organization_id = $1::uuid
    AND feature_code = 'module.loyalty'
  LIMIT 1
`;

export const FIND_POS_BRANCH_STATIC_QRIS_SQL = `
  SELECT static_qris_file_asset_id, static_qris_merchant_name
  FROM branches
  WHERE id = $1::uuid AND organization_id = $2::uuid AND deleted_at IS NULL
  LIMIT 1
`;

export const FIND_ORG_ACTIVE_PAYMENT_GATEWAY_SQL = `
  SELECT provider
  FROM integration_credentials
  WHERE organization_id = $1::uuid
    AND provider = 'COOLPAY'
    AND is_active = true
  ORDER BY updated_at DESC
  LIMIT 1
`;

export const HAS_EXPENSE_COA_ACCOUNTS_SQL = `
  SELECT EXISTS (
    SELECT 1
    FROM gl_accounts
    WHERE organization_id = $1::uuid
      AND account_type = 'EXPENSE'
      AND is_active = true
  ) AS has_coa
`;

export function buildListExpenseCoaAccountsSql(whereClause: string): string {
  return `
  SELECT id, code, name
  FROM gl_accounts
  WHERE ${whereClause}
  ORDER BY code ASC
`;
}

export const APPLY_ALLOCATIONS_TO_INVOICES_IN_TX_SELECT_PAYMENT_ALLOCATIONS_SQL = `
  SELECT invoice_id, amount::text FROM payment_allocations
  WHERE organization_id = $1 AND payment_id = $2
  ORDER BY invoice_id ASC
`;

export const APPLY_ALLOCATIONS_TO_INVOICES_IN_TX_SELECT_INVOICES_SQL = `
  SELECT branch_id,
         status,
         ((amount_paid + $3::numeric(20,4)) > GREATEST(0, grand_total - amount_credited)) AS over,
         ((amount_paid + $3::numeric(20,4)) >= GREATEST(0, grand_total - amount_credited)) AS fully_paid
  FROM invoices WHERE id = $1 AND organization_id = $2 FOR UPDATE
`;

export const APPLY_ALLOCATIONS_TO_INVOICES_IN_TX_UPDATE_INVOICES_SQL = `
  UPDATE invoices
  SET amount_paid = amount_paid + $3::numeric(20,4),
      status = $4::"InvoiceStatus",
      version = version + 1,
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const LOAD_INVOICE_IN_TX_SELECT_INVOICES_SQL = `
  SELECT i.id, i.organization_id, i.branch_id,
         o.name AS org_name,
         org_logo_fa.object_key AS org_logo_object_key,
         COALESCE(org_logo_fa.verified_mime_type, org_logo_fa.declared_mime_type) AS org_logo_mime_type,
         b.name AS branch_name, b.code AS branch_code,
         b.address AS branch_address, b.phone AS branch_phone,
         i.customer_id, c.full_name AS customer_name,
         cashier.full_name AS cashier_name,
         latest_pay.payment_method,
         latest_voucher.voucher_code,
         i.invoice_number, i.currency_code, i.subtotal::text, i.tax_total::text,
         i.discount_total::text, i.grand_total::text, i.amount_paid::text,
         i.amount_credited::text, i.status, i.issued_at, i.voided_at,
         i.void_reason, i.version, i.created_at
  FROM invoices i
  JOIN organizations o ON o.id = i.organization_id
  LEFT JOIN file_assets org_logo_fa
    ON org_logo_fa.id = o.logo_file_asset_id
   AND org_logo_fa.organization_id = o.id
   AND org_logo_fa.owner_resource_type = 'ORGANIZATION'
   AND org_logo_fa.deleted_at IS NULL
   AND org_logo_fa.upload_status = 'READY'
  JOIN branches b ON b.id = i.branch_id AND b.organization_id = i.organization_id
  LEFT JOIN customers c ON c.id = i.customer_id AND c.organization_id = i.organization_id
  LEFT JOIN LATERAL (
    SELECT s.cashier_user_id
    FROM sales s
    WHERE s.invoice_id = i.id AND s.organization_id = i.organization_id
    ORDER BY s.created_at DESC
    LIMIT 1
  ) latest_sale ON true
  LEFT JOIN LATERAL (
    SELECT p.payment_method::text AS payment_method, p.received_by_user_id
    FROM payment_allocations pa
    JOIN payments p
      ON p.id = pa.payment_id AND p.organization_id = pa.organization_id
    WHERE pa.organization_id = i.organization_id
      AND pa.invoice_id = i.id
    ORDER BY p.created_at DESC
    LIMIT 1
  ) latest_pay ON true
  LEFT JOIN users cashier
    ON cashier.id = COALESCE(latest_sale.cashier_user_id, i.issued_by_user_id, latest_pay.received_by_user_id)
  LEFT JOIN LATERAL (
    SELECT pv.code AS voucher_code
    FROM voucher_redemptions vr
    JOIN promo_vouchers pv
      ON pv.id = vr.voucher_id AND pv.organization_id = vr.organization_id
    WHERE vr.organization_id = i.organization_id
      AND vr.invoice_id = i.id
    ORDER BY vr.redeemed_at DESC
    LIMIT 1
  ) latest_voucher ON true
  WHERE i.id = $1 AND i.organization_id = $2
  LIMIT 1
`;

export const LOAD_INVOICE_IN_TX_SELECT_INVOICE_LINES_SQL = `
  SELECT id, description, quantity::text, unit_price::text, discount_amount::text,
         tax_rate_id, tax_amount::text, line_total::text, source_type, source_id, is_active_claim
  FROM invoice_lines WHERE organization_id = $1 AND invoice_id = $2 ORDER BY created_at ASC
`;

export const LOAD_PAYMENT_IN_TX_SELECT_PAYMENTS_SQL = `
  SELECT id, organization_id, branch_id, cash_session_id, payment_method, qris_mode,
         provider, provider_ref, qr_string, currency_code, amount::text, status,
         succeeded_at, verified_at, created_at
  FROM payments WHERE id = $1 AND organization_id = $2 LIMIT 1
`;

export const LOAD_PAYMENT_IN_TX_SELECT_PAYMENT_ALLOCATIONS_SQL = `
  SELECT invoice_id, amount::text FROM payment_allocations
  WHERE organization_id = $1 AND payment_id = $2
`;

export function buildCountInvoicesSELECTInvoicesSql(whereClause: string): string {
  return `SELECT COUNT(*)::int AS total FROM invoices WHERE ${whereClause}`;
}

export function buildListInvoicesSELECTInvoicesSql(
  whereClause: string,
  limitClause = 'LIMIT 100',
): string {
  return `SELECT id FROM invoices WHERE ${whereClause} ORDER BY created_at DESC ${limitClause}`;
}

export const FIND_STOREFRONT_ORDER_PAYMENT_BY_REF_SQL = `
  SELECT er.id, er.entity_id AS order_id, so.branch_id, so.order_number, so.status::text AS order_status, so.voucher_id, so.invoice_id,
         so.total_amount::text AS total_amount
  FROM external_references er
  JOIN storefront_orders so
    ON so.id = er.entity_id AND so.organization_id = er.organization_id
  WHERE er.organization_id = $1
    AND er.entity_type = 'STOREFRONT_ORDER_PAYMENT'
    AND (er.external_id = $2 OR ('PCORD-' || so.order_number) = $2)
  LIMIT 1
  FOR UPDATE OF so
`;

export const MARK_STOREFRONT_ORDER_PAID_BY_WEBHOOK_SQL = `
  UPDATE storefront_orders
  SET status = 'PAID'::"StorefrontOrderStatus",
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2 AND status = 'PENDING_PAYMENT'::"StorefrontOrderStatus"
`;

export const MARK_STOREFRONT_PAYMENT_REF_PAID_SQL = `
  UPDATE external_references
  SET metadata = COALESCE(metadata, '{}'::jsonb) || '{"payment_status": "PAID"}'::jsonb,
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const INSERT_STOREFRONT_PAID_TRACKING_EVENT_SQL = `
  INSERT INTO shipment_tracking_events (
    id, organization_id, order_id, status, location_note, description, occurred_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, 'PAID'::"StorefrontOrderStatus", 'Pembayaran QRIS', $3, NOW()
  )
`;

export const FIND_ORG_BY_SLUG_FOR_WEBHOOK_SQL = `
  SELECT id FROM organizations
  WHERE lower(slug) = lower($1) AND deleted_at IS NULL
  LIMIT 1
`;

export const FIND_STOREFRONT_ORDER_ORG_BY_NUMBER_SQL = `
  SELECT organization_id FROM storefront_orders
  WHERE order_number = $1
  LIMIT 1
`;

export const FIND_ORG_ACTIVE_GATEWAY_CREDENTIALS_SQL = `
  SELECT id, provider, encrypted_config
  FROM integration_credentials
  WHERE organization_id = $1
    AND upper(provider) = upper($2)
    AND is_active = true
  ORDER BY updated_at DESC
  LIMIT 5
`;

export const CANCEL_STOREFRONT_ORDER_BY_WEBHOOK_SQL = `
  UPDATE storefront_orders
  SET status = 'CANCELLED'::"StorefrontOrderStatus",
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2 AND status = 'PENDING_PAYMENT'::"StorefrontOrderStatus"
  RETURNING id, voucher_id
`;

export const DECREMENT_STOREFRONT_VOUCHER_USAGE_BY_WEBHOOK_SQL = `
  UPDATE promo_vouchers
  SET usage_count = GREATEST(0, usage_count - 1), updated_at = NOW()
  WHERE organization_id = $1 AND id = $2
`;

export const RELEASE_STOREFRONT_STOCK_RESERVATIONS_BY_WEBHOOK_SQL = `
  UPDATE stock_reservations
  SET status = 'RELEASED', released_at = NOW(), updated_at = NOW()
  WHERE organization_id = $1
    AND source_type = 'ECOMMERCE_ORDER'
    AND source_id = $2
    AND status = 'ACTIVE'
`;

export const INSERT_STOREFRONT_CANCELLED_TRACKING_EVENT_SQL = `
  INSERT INTO shipment_tracking_events (
    id, organization_id, order_id, status, location_note, description, occurred_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, 'CANCELLED'::"StorefrontOrderStatus", 'Pembayaran QRIS', $3, NOW()
  )
`;
