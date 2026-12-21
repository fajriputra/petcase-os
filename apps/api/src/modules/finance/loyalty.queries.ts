export const LIST_VOUCHERS_SELECT_PROMO_VOUCHERS_SQL = `
  SELECT pv.id, pv.branch_id, b.name AS branch_name, pv.code, pv.name, pv.discount_type,
         pv.discount_value::text, pv.max_discount_amount::text, pv.min_order_amount::text,
         pv.usage_limit_total, pv.usage_limit_per_customer, pv.usage_count,
         pv.starts_at, pv.ends_at, pv.is_active
  FROM promo_vouchers pv
  LEFT JOIN branches b ON b.id = pv.branch_id AND b.organization_id = pv.organization_id
  WHERE pv.organization_id = $1
  ORDER BY pv.created_at DESC
`;

export const CREATE_VOUCHER_INSERT_PROMO_VOUCHERS_SQL = `
  INSERT INTO promo_vouchers (
    id, organization_id, branch_id, code, name, discount_type, discount_value,
    max_discount_amount, min_order_amount, usage_limit_total, usage_limit_per_customer,
    usage_count, starts_at, ends_at, is_active, version, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, $5::"DiscountType", $6::numeric(20,4),
    $7::numeric(20,4), $8::numeric(20,4), $9, $10, 0,
    $11::timestamptz, $12::timestamptz, true, 1, NOW(), NOW()
  )
  RETURNING id, branch_id, code, name, discount_type, discount_value::text,
            max_discount_amount::text, min_order_amount::text, usage_limit_total,
            usage_limit_per_customer, usage_count, starts_at, ends_at, is_active
`;

export const COUNT_CUSTOMER_VOUCHER_REDEMPTIONS_SQL = `
  SELECT COUNT(*)::int AS cnt
  FROM voucher_redemptions
  WHERE organization_id = $1 AND voucher_id = $2 AND customer_id = $3
`;

export const EVALUATE_VOUCHER_IN_TX_SELECT_SQL = `
  SELECT ($2::numeric(20,4) IS NULL OR $1::numeric(20,4) >= $2::numeric(20,4)) AS meets_min,
  LEAST(
    $1::numeric(20,4),
    COALESCE(
      $5::numeric(20,4),
      CASE WHEN $3 = 'PERCENTAGE'
           THEN ROUND(($1::numeric(20,4) * $4::numeric(20,4)) / 100, 4)
           ELSE $4::numeric(20,4)
      END
    ),
    CASE WHEN $3 = 'PERCENTAGE'
         THEN ROUND(($1::numeric(20,4) * $4::numeric(20,4)) / 100, 4)
         ELSE $4::numeric(20,4)
    END
  )::numeric(20,4)::text AS discount
`;

export const GET_PROGRAM_SELECT_LOYALTY_PROGRAMS_SQL = `
  SELECT id, name, points_per_currency_unit::text, currency_unit_amount::text,
         point_redemption_value::text, tiers_json, is_active
  FROM loyalty_programs WHERE organization_id = $1 LIMIT 1
`;

export const UPSERT_PROGRAM_INSERT_LOYALTY_PROGRAMS_SQL = `
  INSERT INTO loyalty_programs (
    id, organization_id, name, points_per_currency_unit, currency_unit_amount,
    point_redemption_value, tiers_json, is_active, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3::numeric(20,6), $4::numeric(20,4),
    $5::numeric(20,4), $6::jsonb, $7, NOW(), NOW()
  )
  ON CONFLICT (organization_id)
  DO UPDATE SET
    name = EXCLUDED.name,
    points_per_currency_unit = EXCLUDED.points_per_currency_unit,
    currency_unit_amount = EXCLUDED.currency_unit_amount,
    point_redemption_value = EXCLUDED.point_redemption_value,
    tiers_json = COALESCE(EXCLUDED.tiers_json, loyalty_programs.tiers_json),
    is_active = EXCLUDED.is_active,
    updated_at = NOW()
  RETURNING id, name, points_per_currency_unit::text, currency_unit_amount::text,
            point_redemption_value::text, tiers_json, is_active
`;

export const LOOKUP_MEMBER_BY_QR_OR_CODE_SQL = `
  SELECT id, code, full_name, phone, loyalty_points_balance, loyalty_tier
  FROM customers
  WHERE organization_id = $1
    AND deleted_at IS NULL
    AND (
      UPPER(code) = UPPER($2)
      OR UPPER('PCO-MBR-' || LEFT(id::text, 8)) = UPPER($2)
      OR id::text = $2
    )
  LIMIT 1
`;

export const GET_CUSTOMER_LOYALTY_SELECT_CUSTOMERS_SQL = `
  SELECT id, loyalty_points_balance, loyalty_tier
  FROM customers WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL LIMIT 1
`;

export const GET_CUSTOMER_LOYALTY_SELECT_LOYALTY_POINT_LEDGERS_SQL = `
  SELECT id, entry_type, points_delta, balance_after, notes, occurred_at
  FROM loyalty_point_ledgers
  WHERE organization_id = $1 AND customer_id = $2
  ORDER BY occurred_at DESC LIMIT 50
`;

export const REDEEM_POINTS_SELECT_CUSTOMERS_SQL = `
  SELECT loyalty_points_balance FROM customers
  WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL FOR UPDATE
`;

export const REDEEM_POINTS_UPDATE_CUSTOMERS_SQL = `
  UPDATE customers SET loyalty_points_balance = $3, updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const REDEEM_POINTS_INSERT_LOYALTY_POINT_LEDGERS_SQL = `
  INSERT INTO loyalty_point_ledgers (
    id, organization_id, branch_id, customer_id, entry_type, points_delta,
    balance_after, reference_type, notes, actor_user_id, occurred_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, 'REDEEM', $4, $5, 'MANUAL_REDEEM', $6, $7, NOW())
`;

export function buildEvaluateVoucherInTxSELECTPromoVouchersSql(lockClause: string): string {
  return `SELECT id, branch_id, code, discount_type, discount_value::text, max_discount_amount::text,
              min_order_amount::text, usage_limit_total, usage_limit_per_customer, usage_count, is_active,
              (NOW() >= starts_at AND NOW() <= ends_at) AS within_window
       FROM promo_vouchers
       WHERE organization_id = $1 AND code = $2
       ${lockClause}
       LIMIT 1`;
}
