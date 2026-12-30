export const FIND_ACTIVE_PLAN_BY_CODE_SQL = `
  SELECT id, code, name, price_amount::text AS price_amount, billing_interval::text AS billing_interval
  FROM plans WHERE code = $1 AND is_active = true LIMIT 1`;

export const INSERT_TRIAL_SUBSCRIPTION_SQL = `
  INSERT INTO subscriptions (
    id, organization_id, plan_id, status,
    current_period_start, current_period_end, trial_ends_at,
    created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, 'TRIALING',
    NOW(), NOW() + INTERVAL '14 days', NOW() + INTERVAL '14 days',
    NOW(), NOW()
  )
  RETURNING id, status::text AS status, trial_ends_at`;

export const INSERT_INITIAL_BILLING_REQUIRED_SUBSCRIPTION_SQL = `
  INSERT INTO subscriptions (
    id, organization_id, plan_id, status,
    current_period_start, current_period_end, trial_ends_at, grace_ends_at,
    created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, 'PAST_DUE',
    NOW(), NOW(), NULL, NOW() + INTERVAL '7 days',
    NOW(), NOW()
  )
  RETURNING id, status::text AS status, trial_ends_at`;

export const LIST_PLAN_ENTITLEMENTS_SQL = `
  SELECT feature_code, entitlement_type, is_enabled, limit_value
  FROM plan_entitlements
  WHERE plan_id = $1`;

export const UPSERT_ORG_ENTITLEMENT_FROM_PLAN_SQL = `
  INSERT INTO organization_entitlements (
    id, organization_id, feature_code, entitlement_type,
    is_enabled, limit_value, source, effective_from, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3::"EntitlementType",
    $4, $5, 'PLAN', NOW(), NOW(), NOW()
  )
  ON CONFLICT (organization_id, feature_code) DO UPDATE SET
    entitlement_type = EXCLUDED.entitlement_type,
    is_enabled = EXCLUDED.is_enabled,
    limit_value = EXCLUDED.limit_value,
    source = 'PLAN',
    updated_at = NOW()
  WHERE organization_entitlements.source = 'PLAN'`;

export const LIST_AVAILABLE_PLANS_SQL = `
  SELECT p.id, p.code, p.name, p.description, p.billing_interval, p.currency_code,
         p.price_amount::text AS price_amount
  FROM plans p
  WHERE p.is_active = true
  ORDER BY p.price_amount::numeric ASC`;

export const LIST_ALL_ACTIVE_PLAN_ENTITLEMENTS_SQL = `
  SELECT pe.plan_id, pe.feature_code, pe.entitlement_type::text AS entitlement_type,
         pe.is_enabled, pe.limit_value
  FROM plan_entitlements pe
  JOIN plans p ON p.id = pe.plan_id
  WHERE p.is_active = true
  ORDER BY pe.feature_code ASC`;

export const FIND_CURRENT_SUBSCRIPTION_SQL = `
  SELECT s.id, s.status, s.current_period_start, s.current_period_end,
         s.trial_ends_at, s.grace_ends_at,
         p.id AS plan_id, p.code AS plan_code, p.name AS plan_name,
         p.billing_interval, p.currency_code, p.price_amount::text,
         settled.billing_interval AS latest_settled_billing_interval,
         settled.base_amount AS latest_settled_base_amount
  FROM subscriptions s
  JOIN plans p ON p.id = s.plan_id
  LEFT JOIN LATERAL (
    SELECT er.metadata->>'billing_interval' AS billing_interval,
           COALESCE(er.metadata->>'base_amount', er.metadata->>'amount') AS base_amount
    FROM external_references er
    WHERE er.organization_id = s.organization_id
      AND er.entity_type = 'SUBSCRIPTION_CHECKOUT'
      AND er.entity_id = s.id
      AND er.metadata->>'settlement_status' IN ('SETTLEMENT', 'PAID')
    ORDER BY er.updated_at DESC
    LIMIT 1
  ) settled ON true
  WHERE s.organization_id = $1
  ORDER BY s.created_at DESC
  LIMIT 1`;

export const LIST_ORG_ENTITLEMENTS_SQL = `
  SELECT feature_code, entitlement_type, is_enabled, limit_value, source
  FROM organization_entitlements
  WHERE organization_id = $1
  ORDER BY feature_code ASC`;

export const COUNT_ACTIVE_BRANCHES_SQL = `
  SELECT count(*)::text AS count FROM branches
  WHERE organization_id = $1 AND deleted_at IS NULL AND is_active = true`;

export const COUNT_ACTIVE_STAFF_SQL = `
  SELECT count(*)::text AS count FROM memberships
  WHERE organization_id = $1 AND status IN ('INVITED', 'ACTIVE')`;

export const LIST_USAGE_LIMITS_SQL = `
  SELECT feature_code, limit_value FROM organization_entitlements
  WHERE organization_id = $1 AND feature_code IN ('limit.max_branches', 'limit.max_staff')`;

export const LIST_EFFECTIVE_QUOTA_ENTITLEMENTS_SQL = `
  SELECT feature_code, is_enabled, limit_value
  FROM organization_entitlements
  WHERE organization_id = $1
    AND feature_code IN ('limit.max_branches', 'limit.max_staff')`;

export const LOCK_LATEST_SUBSCRIPTION_SQL = `
  SELECT s.id,
         s.plan_id,
         s.status::text AS status,
         s.current_period_end,
         p.price_amount::text AS current_price_amount
  FROM subscriptions s
  JOIN plans p ON p.id = s.plan_id
  WHERE s.organization_id = $1
  ORDER BY s.created_at DESC
  LIMIT 1
  FOR UPDATE OF s`;

export const ACTIVATE_SUBSCRIPTION_PLAN_SQL = `
  UPDATE subscriptions
  SET plan_id = $2, status = 'ACTIVE', updated_at = NOW()
  WHERE id = $1 AND organization_id = $3`;

export const APPLY_SCHEDULED_SUBSCRIPTION_PLAN_SQL = `
  UPDATE subscriptions
  SET plan_id = $2, updated_at = NOW()
  WHERE id = $1 AND organization_id = $3`;

export const FIND_ACTIVE_PLAN_FOR_CHECKOUT_SQL = `
  SELECT id, code, name, billing_interval::text AS billing_interval,
         currency_code, price_amount::text AS price_amount
  FROM plans
  WHERE code = $1 AND is_active = true
  LIMIT 1`;

export const LOCK_LATEST_SUBSCRIPTION_WITH_STATUS_SQL = `
  SELECT s.id,
         s.plan_id,
         s.status::text AS status,
         s.current_period_start,
         s.current_period_end,
         p.billing_interval::text AS current_billing_interval,
         p.price_amount::text AS current_price_amount,
         p.name AS current_plan_name,
         settled.billing_interval AS latest_settled_billing_interval,
         settled.base_amount AS latest_settled_base_amount
  FROM subscriptions s
  JOIN plans p ON p.id = s.plan_id
  LEFT JOIN LATERAL (
    SELECT er.metadata->>'billing_interval' AS billing_interval,
           COALESCE(er.metadata->>'base_amount', er.metadata->>'amount') AS base_amount
    FROM external_references er
    WHERE er.organization_id = s.organization_id
      AND er.entity_type = 'SUBSCRIPTION_CHECKOUT'
      AND er.entity_id = s.id
      AND er.metadata->>'settlement_status' IN ('SETTLEMENT', 'PAID')
    ORDER BY er.updated_at DESC
    LIMIT 1
  ) settled ON true
  WHERE s.organization_id = $1
  ORDER BY s.created_at DESC
  LIMIT 1
  FOR UPDATE OF s`;

export const UPDATE_SUBSCRIPTION_CHECKOUT_REF_SQL = `
  UPDATE subscriptions
  SET external_billing_ref = $2,
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $3`;

export const INSERT_SUBSCRIPTION_CHECKOUT_EXT_REF_SQL = `
  INSERT INTO external_references (
    id, organization_id, provider, entity_type, entity_id,
    external_id, metadata, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, 'SUBSCRIPTION_CHECKOUT', $3,
    $4, $5::jsonb, NOW(), NOW()
  )
  ON CONFLICT (organization_id, provider, entity_type, external_id) DO UPDATE SET
    metadata = EXCLUDED.metadata,
    updated_at = NOW()`;

export const FIND_SUBSCRIPTION_CHECKOUT_EXT_REF_SQL = `
  SELECT id, entity_id AS subscription_id, external_id, provider, metadata
  FROM external_references
  WHERE organization_id = $1
    AND entity_type = 'SUBSCRIPTION_CHECKOUT'
    AND (external_id = $2 OR metadata->>'order_id' = $2)
  ORDER BY created_at DESC
  LIMIT 1
  FOR UPDATE`;

export const ACTIVATE_SUBSCRIPTION_FROM_CHECKOUT_SQL = `
  UPDATE subscriptions
  SET plan_id = $2,
      status = 'ACTIVE',
      current_period_start = CASE
        WHEN $6::boolean AND status = 'ACTIVE' AND plan_id = $2 AND current_period_end > NOW()
          THEN current_period_start
        ELSE NOW()
      END,
      current_period_end = CASE
        WHEN $6::boolean AND status = 'ACTIVE' AND plan_id = $2
          THEN GREATEST(COALESCE(current_period_end, NOW()), NOW()) + ($4 || ' days')::interval
        ELSE NOW() + ($4 || ' days')::interval
      END,
      grace_ends_at = NULL,
      external_billing_ref = $5,
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $3`;

export const MARK_SUBSCRIPTION_CHECKOUT_SETTLED_SQL = `
  UPDATE external_references
  SET metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object(
        'settlement_status', 'SETTLEMENT',
        'settled_at', NOW()::text,
        'provider_event_id', $3::text
      ),
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2`;

export const FIND_PENDING_SUBSCRIPTION_CHECKOUTS_SQL = `
  SELECT er.id,
         er.entity_id AS subscription_id,
         s.status::text AS subscription_status,
         er.external_id,
         er.provider,
         er.metadata,
         er.created_at
  FROM external_references er
  JOIN subscriptions s ON s.id = er.entity_id AND s.organization_id = er.organization_id
  WHERE er.organization_id = $1
    AND er.entity_type = 'SUBSCRIPTION_CHECKOUT'
    AND COALESCE(er.metadata->>'settlement_status', 'PENDING') = 'PENDING'
  ORDER BY er.created_at DESC
  LIMIT 10`;

export const MARK_SUBSCRIPTION_CHECKOUT_TERMINAL_SQL = `
  UPDATE external_references
  SET metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object(
        'settlement_status', $3::text,
        'terminated_at', NOW()::text,
        'cancel_reason', $4::text
      ),
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2`;

export const FIND_SCHEDULED_PLAN_CHANGE_SQL = `
  SELECT id, entity_id AS subscription_id, metadata
  FROM external_references
  WHERE organization_id = $1
    AND provider = 'PAWSNORA'
    AND entity_type = 'SUBSCRIPTION_SCHEDULED_PLAN'
    AND entity_id = $2
  LIMIT 1`;

export const UPSERT_SCHEDULED_PLAN_CHANGE_SQL = `
  INSERT INTO external_references (
    id, organization_id, provider, entity_type, entity_id,
    external_id, metadata, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, 'PAWSNORA', 'SUBSCRIPTION_SCHEDULED_PLAN', $2::uuid,
    $3::text, $4::jsonb, NOW(), NOW()
  )
  ON CONFLICT (organization_id, provider, entity_type, external_id) DO UPDATE SET
    entity_id = EXCLUDED.entity_id,
    metadata = EXCLUDED.metadata,
    updated_at = NOW()`;

export const DELETE_SCHEDULED_PLAN_CHANGE_SQL = `
  DELETE FROM external_references
  WHERE organization_id = $1
    AND provider = 'PAWSNORA'
    AND entity_type = 'SUBSCRIPTION_SCHEDULED_PLAN'
    AND entity_id = $2`;

export const LIST_TARGET_PLAN_LIMITS_SQL = `
  SELECT feature_code, limit_value
  FROM plan_entitlements
  WHERE plan_id = $1
    AND feature_code IN ('limit.max_branches', 'limit.max_staff')`;

export const LIST_BRANCHES_FOR_QUOTA_ENFORCEMENT_SQL = `
  WITH resolved_primary AS (
    SELECT COALESCE(
      (
        SELECT b.id
        FROM external_references er
        JOIN branches b
          ON b.id = er.entity_id
         AND b.organization_id = er.organization_id
         AND b.deleted_at IS NULL
        WHERE er.organization_id = $1::uuid
          AND er.provider = 'PAWSNORA'
          AND er.entity_type = 'PRIMARY_BRANCH'
          AND er.external_id = 'PRIMARY'
        LIMIT 1
      ),
      (
        SELECT b.id
        FROM branches b
        WHERE b.organization_id = $1::uuid
          AND b.deleted_at IS NULL
        ORDER BY CASE WHEN b.code = 'MAIN' THEN 0 ELSE 1 END ASC, b.created_at ASC
        LIMIT 1
      )
    ) AS primary_id
  )
  SELECT b.id, b.code, b.name, b.is_active, (b.id = rp.primary_id) AS is_primary
  FROM branches b
  CROSS JOIN resolved_primary rp
  WHERE b.organization_id = $1::uuid AND b.deleted_at IS NULL
  ORDER BY (b.id = rp.primary_id) DESC, b.is_active DESC, b.created_at ASC
  FOR UPDATE OF b`;

export const ACTIVATE_SINGLE_BRANCH_SQL = `
  UPDATE branches
  SET is_active = true, updated_at = NOW()
  WHERE id = $1::uuid AND organization_id = $2::uuid`;

export const DEACTIVATE_BRANCHES_BY_IDS_SQL = `
  UPDATE branches
  SET is_active = false, is_public_listed = false, updated_at = NOW()
  WHERE organization_id = $1::uuid AND id = ANY($2::uuid[])`;

export const UNLIST_PUBLIC_PROFILES_BY_BRANCH_IDS_SQL = `
  UPDATE branch_public_profiles
  SET is_listed = false, updated_at = NOW()
  WHERE organization_id = $1::uuid AND branch_id = ANY($2::uuid[]) AND is_listed = true`;

export const FIND_SUBSCRIPTION_CHECKOUT_STATUS_SQL = `
  SELECT er.external_id AS payment_reference,
         er.provider,
         er.metadata,
         s.id AS subscription_id,
         s.status::text AS subscription_status,
         s.current_period_end,
         p.code AS active_plan_code,
         p.name AS active_plan_name
  FROM external_references er
  JOIN subscriptions s ON s.id = er.entity_id AND s.organization_id = er.organization_id
  JOIN plans p ON p.id = s.plan_id
  WHERE er.organization_id = $1
    AND er.entity_type = 'SUBSCRIPTION_CHECKOUT'
    AND (er.external_id = $2 OR er.metadata->>'order_id' = $2)
  ORDER BY er.created_at DESC
  LIMIT 1`;

export const LIST_SUBSCRIPTION_INVOICES_SQL = `
  SELECT er.id,
         er.external_id,
         er.provider,
         er.metadata,
         er.created_at,
         er.updated_at,
         o.name AS organization_name,
         ol.tax_registration_no
  FROM external_references er
  JOIN organizations o ON o.id = er.organization_id
  LEFT JOIN organization_localizations ol ON ol.organization_id = er.organization_id
  WHERE er.organization_id = $1
    AND er.entity_type = 'SUBSCRIPTION_CHECKOUT'
  ORDER BY er.created_at DESC
  LIMIT 50`;

export const FIND_ORG_OWNER_CONTACT_SQL = `
  SELECT u.email, u.full_name, o.name AS organization_name
  FROM memberships m
  JOIN users u ON u.id = m.user_id
  JOIN organizations o ON o.id = m.organization_id
  LEFT JOIN membership_roles mr ON mr.membership_id = m.id AND mr.organization_id = m.organization_id
  LEFT JOIN roles r ON r.id = mr.role_id AND r.organization_id = m.organization_id
  WHERE m.organization_id = $1 AND m.status = 'ACTIVE'::"MembershipStatus"
  ORDER BY CASE WHEN r.code = 'ORG_OWNER' THEN 0 ELSE 1 END ASC, m.created_at ASC
  LIMIT 1`;
