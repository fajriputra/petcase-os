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

export const CREATE_INVOICE_SELECT_TAX_RATES_SQL = `
  SELECT rate_percent::text FROM tax_rates
  WHERE id = $1 AND organization_id = $2 AND is_active = true LIMIT 1
`;

export const CREATE_INVOICE_INSERT_INVOICE_LINES_SQL = `
  INSERT INTO invoice_lines (
    id, organization_id, invoice_id, description, quantity, unit_price,
    discount_amount, tax_rate_id, tax_amount, line_total,
    source_type, source_id, is_active_claim, created_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4::numeric(20,6), $5::numeric(20,4),
    $6::numeric(20,4), $7,
    ROUND(GREATEST(0, ($4::numeric(20,6) * $5::numeric(20,4)) - $6::numeric(20,4)) * ($8::numeric(10,4) / 100), 4),
    (GREATEST(0, ($4::numeric(20,6) * $5::numeric(20,4)) - $6::numeric(20,4))
     + ROUND(GREATEST(0, ($4::numeric(20,6) * $5::numeric(20,4)) - $6::numeric(20,4)) * ($8::numeric(10,4) / 100), 4))::numeric(20,4),
    $9, $10, true, NOW()
  )
`;

export const CREATE_INVOICE_UPDATE_INVOICES_SQL = `
  UPDATE invoices
  SET subtotal = COALESCE((SELECT SUM((quantity * unit_price)::numeric(20,4)) FROM invoice_lines WHERE organization_id = $1 AND invoice_id = $2), 0),
      discount_total = COALESCE((SELECT SUM(discount_amount) FROM invoice_lines WHERE organization_id = $1 AND invoice_id = $2), 0),
      tax_total = COALESCE((SELECT SUM(tax_amount) FROM invoice_lines WHERE organization_id = $1 AND invoice_id = $2), 0),
      grand_total = COALESCE((SELECT SUM(line_total) FROM invoice_lines WHERE organization_id = $1 AND invoice_id = $2), 0),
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
  SELECT name, sell_price::text,
         (sell_price * $3::numeric(20,6))::numeric(20,4)::text AS line_sub
  FROM product_variants
  WHERE id = $1 AND organization_id = $2 AND is_active = true AND deleted_at IS NULL
  LIMIT 1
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
    gen_random_uuid(), $1, $2, $3, $4, 'IDR',
    1, $5::numeric(20,4), 0, $6::numeric(20,4), $7::numeric(20,4),
    $7::numeric(20,4), 0, 'PAID', NOW(), $8,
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
    $6, 'COMPLETED', 'IDR', $7::numeric(20,4), $8::numeric(20,4), 0,
    $9::numeric(20,4), $10, NOW(), 1, NOW(), NOW()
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
    $5::numeric(20,6), $6::numeric(20,4), 0, 0, $7::numeric(20,4), NOW()
  )
  RETURNING id
`;

export const COMPLETE_POS_SALE_INSERT_INVOICE_LINES_SQL = `
  INSERT INTO invoice_lines (
    id, organization_id, invoice_id, description, quantity, unit_price,
    discount_amount, tax_amount, line_total, source_type, source_id,
    is_active_claim, created_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4::numeric(20,6), $5::numeric(20,4),
    0, 0, $6::numeric(20,4), 'SALE_LINE', $7, true, NOW()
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
    'MANUAL', 'IDR', 1, $6::numeric(20,4), 'SUCCEEDED', $7, NOW(), NOW(), NOW()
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
         e.incurred_date, e.vendor_name, e.created_at
  FROM expenses e
  LEFT JOIN gl_accounts ga
    ON ga.id = e.coa_account_id AND ga.organization_id = e.organization_id
  WHERE ${whereClause}
  ORDER BY e.incurred_date DESC, e.created_at DESC
`;
}

export const CREATE_EXPENSE_INSERT_EXPENSES_SQL = `
  INSERT INTO expenses (
    id, organization_id, branch_id, coa_account_id, category, description, currency_code,
    amount, incurred_date, vendor_name, recorded_by_user_id, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $9::uuid, $3, $4, 'IDR',
    $5::numeric(20,4), $6::date, $7, $8, NOW(), NOW()
  )
  RETURNING id, branch_id, coa_account_id, category, description, currency_code, amount::text,
            incurred_date, vendor_name, created_at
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
    AND provider IN ('MIDTRANS', 'XENDIT')
    AND is_active = true
  ORDER BY CASE WHEN provider = 'MIDTRANS' THEN 0 ELSE 1 END ASC, updated_at DESC
  LIMIT 1
`;

export const LIST_EXPENSE_COA_ACCOUNTS_SQL = `
  SELECT id, code, name
  FROM gl_accounts
  WHERE organization_id = $1::uuid
    AND account_type = 'EXPENSE'
    AND is_active = true
  ORDER BY code ASC
`;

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
  SELECT i.id, i.organization_id, i.branch_id, i.customer_id, c.full_name AS customer_name,
         i.invoice_number, i.currency_code, i.subtotal::text, i.tax_total::text,
         i.discount_total::text, i.grand_total::text, i.amount_paid::text,
         i.amount_credited::text, i.status, i.issued_at, i.voided_at,
         i.void_reason, i.version, i.created_at
  FROM invoices i
  LEFT JOIN customers c ON c.id = i.customer_id AND c.organization_id = i.organization_id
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
  SELECT er.id, er.entity_id AS order_id, so.order_number, so.status::text AS order_status, so.voucher_id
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
