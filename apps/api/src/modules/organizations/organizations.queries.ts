export const LOCK_USER_FOR_ORG_CREATION_SQL = `SELECT id FROM users WHERE id = $1 FOR UPDATE`;

export const SET_AUTH_USER_SCOPE_SQL = `SELECT set_config('app.auth_user_id', $1, true)`;

export const CHECK_USER_HAS_MEMBERSHIP_SQL = `SELECT id FROM memberships WHERE user_id = $1 LIMIT 1`;

export const CREATE_ORGANIZATION_SELECT_ORGANIZATIONS_SQL = `SELECT id FROM organizations WHERE slug = $1 LIMIT 1`;

export const CREATE_ORGANIZATION_INSERT_ORGANIZATIONS_SQL = `
  INSERT INTO organizations (
    id, name, slug, status, business_type, country_code, locale, timezone, currency_code,
    created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, 'ACTIVE', $3::"BusinessType", $4, $5, $6, $7,
    NOW(), NOW()
  )
  RETURNING id, created_at
`;

export const CREATE_ORGANIZATION_SELECT_SQL = `SELECT set_config('app.current_organization_id', $1, true)`;

export const CREATE_ORGANIZATION_INSERT_ORGANIZATION_LOCALIZATIONS_SQL = `
  INSERT INTO organization_localizations (
    id, organization_id, country_code, locale, timezone, currency_code,
    date_format, time_format, is_tax_registered, blind_stock_opname, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, $5,
    'DD/MM/YYYY', 'HH:mm', false, true, NOW(), NOW()
  )
`;

export const CREATE_ORGANIZATION_INSERT_BRANCHES_SQL = `
  INSERT INTO branches (
    id, organization_id, code, name, timezone, currency_code,
    is_24_hours, is_emergency_ready, is_public_listed, is_active, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, 'MAIN', $2, $3, $4,
    false, false, false, true, NOW(), NOW()
  )
  RETURNING id, code, name
`;

export const CREATE_ORGANIZATION_INSERT_BRANCH_OPERATING_HOURS_SQL = `
  INSERT INTO branch_operating_hours (
    id, organization_id, branch_id, day_of_week, is_closed, open_time, close_time,
    created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, false, '08:00', '20:00', NOW(), NOW())
`;

export const CREATE_ORGANIZATION_INSERT_MEMBERSHIPS_SQL = `
  INSERT INTO memberships (
    id, organization_id, user_id, status, branch_scope_mode, joined_at, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, 'ACTIVE', 'ALL_BRANCHES', NOW(), NOW(), NOW())
  RETURNING id
`;

export const CREATE_ORGANIZATION_INSERT_MEMBERSHIP_ROLES_SQL = `
  INSERT INTO membership_roles (id, organization_id, membership_id, role_id, branch_id, created_at)
  VALUES (gen_random_uuid(), $1, $2, $3, NULL, NOW())
`;

export const GET_CURRENT_ORGANIZATION_SELECT_ORGANIZATIONS_SQL = `
  SELECT o.id, o.name, o.slug, o.status, o.business_type, o.country_code,
         o.locale, o.timezone, o.currency_code, o.created_at,
         ol.blind_stock_opname, ol.is_tax_registered, ol.tax_registration_no,
         ol.date_format, ol.time_format
  FROM organizations o
  LEFT JOIN organization_localizations ol ON ol.organization_id = o.id
  WHERE o.id = $1 AND o.deleted_at IS NULL
  LIMIT 1
`;

export const UPDATE_CURRENT_ORGANIZATION_UPDATE_ORGANIZATIONS_SQL = `
  UPDATE organizations
  SET name = COALESCE($2, name),
      locale = COALESCE($3, locale),
      timezone = COALESCE($4, timezone),
      currency_code = COALESCE($5, currency_code),
      updated_at = NOW()
  WHERE id = $1
`;

export const UPDATE_CURRENT_ORGANIZATION_UPDATE_ORGANIZATION_LOCALIZATIONS_SQL = `
  UPDATE organization_localizations
  SET locale = COALESCE($2, locale),
      timezone = COALESCE($3, timezone),
      currency_code = COALESCE($4, currency_code),
      blind_stock_opname = COALESCE($5, blind_stock_opname),
      is_tax_registered = COALESCE($6, is_tax_registered),
      tax_registration_no = CASE
        WHEN $7::boolean THEN NULL
        ELSE COALESCE($8, tax_registration_no)
      END,
      updated_at = NOW()
  WHERE organization_id = $1
`;

export const CREATE_BRANCH_SELECT_ORGANIZATION_ENTITLEMENTS_SQL = `
  SELECT limit_value, is_enabled
  FROM organization_entitlements
  WHERE organization_id = $1 AND feature_code = 'limit.max_branches'
  FOR UPDATE
`;

export const CREATE_BRANCH_SELECT_BRANCHES_SQL = `
  SELECT count(*)::text AS count
  FROM branches
  WHERE organization_id = $1 AND deleted_at IS NULL AND is_active = true
`;

export const CREATE_BRANCH_SELECT_BRANCHES_2_SQL = `SELECT id FROM branches WHERE organization_id = $1 AND code = $2 LIMIT 1`;

export const CREATE_BRANCH_INSERT_BRANCHES_SQL = `
  INSERT INTO branches (
    id, organization_id, code, name, address, phone,
    latitude, longitude, province_code, city_code, district_code, village_code,
    postal_code, biteship_area_id,
    timezone, is_24_hours, is_emergency_ready, emergency_phone, is_public_listed,
    is_active, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, $5,
    $6::numeric, $7::numeric, $8, $9, $10, $11,
    $17, $18,
    $12, $13, $14, $15, $16,
    true, NOW(), NOW()
  )
  RETURNING id, code, name, is_24_hours, is_emergency_ready, is_public_listed, is_active, created_at
`;

export const UPSERT_PRIMARY_BRANCH_SQL = `
  INSERT INTO external_references (
    id, organization_id, provider, entity_type, entity_id,
    external_id, metadata, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1::uuid, 'PAWSNORA', 'PRIMARY_BRANCH', $2::uuid,
    'PRIMARY', jsonb_build_object('set_at', NOW()::text), NOW(), NOW()
  )
  ON CONFLICT (organization_id, provider, entity_type, external_id) DO UPDATE SET
    entity_id = EXCLUDED.entity_id,
    metadata = EXCLUDED.metadata,
    updated_at = NOW()
`;

export const FIND_PRIMARY_BRANCH_ID_SQL = `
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
  ) AS id
`;

export const LIST_BRANCHES_ALL_SQL = `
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
  SELECT b.id, b.code, b.name, b.address, b.phone, b.latitude::text, b.longitude::text,
         b.province_code, b.city_code, b.district_code, b.village_code,
         b.postal_code, b.biteship_area_id,
         b.timezone, b.currency_code, b.is_24_hours, b.is_emergency_ready,
         b.emergency_phone, b.is_public_listed, b.static_qris_file_asset_id,
         b.static_qris_merchant_name, b.is_active,
         (b.id = rp.primary_id) AS is_primary,
         b.created_at
  FROM branches b
  CROSS JOIN resolved_primary rp
  WHERE b.organization_id = $1::uuid AND b.deleted_at IS NULL
  ORDER BY (b.id = rp.primary_id) DESC, b.created_at ASC
`;

export const LIST_BRANCHES_EXPLICIT_SQL = `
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
  SELECT b.id, b.code, b.name, b.address, b.phone, b.latitude::text, b.longitude::text,
         b.province_code, b.city_code, b.district_code, b.village_code,
         b.postal_code, b.biteship_area_id,
         b.timezone, b.currency_code, b.is_24_hours, b.is_emergency_ready,
         b.emergency_phone, b.is_public_listed, b.static_qris_file_asset_id,
         b.static_qris_merchant_name, b.is_active,
         (b.id = rp.primary_id) AS is_primary,
         b.created_at
  FROM branches b
  CROSS JOIN resolved_primary rp
  WHERE b.organization_id = $1::uuid AND b.deleted_at IS NULL AND b.id = ANY($2::uuid[])
  ORDER BY (b.id = rp.primary_id) DESC, b.created_at ASC
`;

export const UPDATE_BRANCH_SELECT_BRANCHES_SQL = `
  SELECT id, is_active FROM branches WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL LIMIT 1
`;

export const UPDATE_BRANCH_UPDATE_BRANCHES_SQL = `
  UPDATE branches
  SET name = COALESCE($3, name),
      address = COALESCE($4, address),
      phone = COALESCE($5, phone),
      latitude = COALESCE($6::numeric, latitude),
      longitude = COALESCE($7::numeric, longitude),
      province_code = CASE WHEN $14::text IS NOT NULL THEN NULLIF($14::text, '') ELSE province_code END,
      city_code = CASE WHEN $15::text IS NOT NULL THEN NULLIF($15::text, '') ELSE city_code END,
      district_code = CASE WHEN $16::text IS NOT NULL THEN NULLIF($16::text, '') ELSE district_code END,
      village_code = CASE WHEN $17::text IS NOT NULL THEN NULLIF($17::text, '') ELSE village_code END,
      postal_code = CASE WHEN $18::text IS NOT NULL THEN NULLIF($18::text, '') ELSE postal_code END,
      biteship_area_id = CASE WHEN $19::text IS NOT NULL THEN NULLIF($19::text, '') ELSE biteship_area_id END,
      timezone = COALESCE($8, timezone),
      is_24_hours = COALESCE($9, is_24_hours),
      is_emergency_ready = COALESCE($10, is_emergency_ready),
      emergency_phone = COALESCE($11, emergency_phone),
      is_public_listed = CASE
        WHEN COALESCE($13, is_active) = false THEN false
        ELSE COALESCE($12, is_public_listed)
      END,
      is_active = COALESCE($13, is_active),
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
  RETURNING id, code, name, address, phone, latitude::text, longitude::text,
            province_code, city_code, district_code, village_code,
            postal_code, biteship_area_id, is_24_hours, is_emergency_ready,
            emergency_phone, is_public_listed, is_active
`;

export const SYNC_BRANCH_LOCATION_TO_PUBLIC_PROFILE_SQL = `
  UPDATE branch_public_profiles
  SET branch_name = COALESCE($3, branch_name),
      address = COALESCE($4, address),
      phone = COALESCE($5, phone),
      province = CASE WHEN $6::text IS NOT NULL THEN NULLIF($6::text, '') ELSE province END,
      city = CASE WHEN $7::text IS NOT NULL THEN NULLIF($7::text, '') ELSE city END,
      district = CASE WHEN $8::text IS NOT NULL THEN NULLIF($8::text, '') ELSE district END,
      subdistrict = CASE WHEN $9::text IS NOT NULL THEN NULLIF($9::text, '') ELSE subdistrict END,
      postal_code = CASE WHEN $10::text IS NOT NULL THEN NULLIF($10::text, '') ELSE postal_code END,
      biteship_area_id = CASE WHEN $11::text IS NOT NULL THEN NULLIF($11::text, '') ELSE biteship_area_id END,
      latitude = COALESCE($12::numeric, latitude),
      longitude = COALESCE($13::numeric, longitude),
      is_24_hours = COALESCE($14, is_24_hours),
      is_emergency_ready = COALESCE($15, is_emergency_ready),
      is_listed = COALESCE($16, is_listed),
      updated_at = NOW()
  WHERE organization_id = $1::uuid AND branch_id = $2::uuid
`;

export const SYNC_BRANCH_HOURS_TO_PUBLIC_PROFILE_SQL = `
  UPDATE branch_public_profiles
  SET operating_hours_json = $3::jsonb,
      updated_at = NOW()
  WHERE organization_id = $1::uuid AND branch_id = $2::uuid
`;

export const UPDATE_BRANCH_STATIC_QRIS_UPDATE_BRANCHES_SQL = `
  UPDATE branches
  SET static_qris_file_asset_id = CASE
        WHEN $3::boolean THEN NULL
        ELSE COALESCE($4::uuid, static_qris_file_asset_id)
      END,
      static_qris_merchant_name = CASE
        WHEN $3::boolean THEN NULL
        ELSE COALESCE($5, static_qris_merchant_name)
      END,
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
  RETURNING id, code, name, static_qris_file_asset_id, static_qris_merchant_name
`;

export const GET_OPERATING_HOURS_SELECT_BRANCH_OPERATING_HOURS_SQL = `
  SELECT id, day_of_week, is_closed, open_time, close_time
  FROM branch_operating_hours
  WHERE organization_id = $1 AND branch_id = $2
  ORDER BY day_of_week ASC
`;

export const REPLACE_OPERATING_HOURS_INSERT_BRANCH_OPERATING_HOURS_SQL = `
  INSERT INTO branch_operating_hours (
    id, organization_id, branch_id, day_of_week, is_closed, open_time, close_time,
    created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, NOW(), NOW())
  ON CONFLICT (organization_id, branch_id, day_of_week) DO UPDATE SET
    is_closed = EXCLUDED.is_closed,
    open_time = EXCLUDED.open_time,
    close_time = EXCLUDED.close_time,
    updated_at = NOW()
`;

export const LIST_HOLIDAYS_SELECT_BRANCH_HOLIDAYS_SQL = `
  SELECT id, holiday_date, name, is_closed, open_time, close_time
  FROM branch_holidays
  WHERE organization_id = $1 AND branch_id = $2
  ORDER BY holiday_date ASC
`;

export const CREATE_HOLIDAY_INSERT_BRANCH_HOLIDAYS_SQL = `
  INSERT INTO branch_holidays (
    id, organization_id, branch_id, holiday_date, name, is_closed, open_time, close_time,
    created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3::date, $4, $5, $6, $7, NOW(), NOW())
  ON CONFLICT (organization_id, branch_id, holiday_date) DO UPDATE SET
    name = EXCLUDED.name,
    is_closed = EXCLUDED.is_closed,
    open_time = EXCLUDED.open_time,
    close_time = EXCLUDED.close_time,
    updated_at = NOW()
  RETURNING id, holiday_date, name, is_closed, open_time, close_time
`;

export const DELETE_HOLIDAY_DELETE_BRANCH_HOLIDAYS_SQL = `
  DELETE FROM branch_holidays
  WHERE id = $1 AND organization_id = $2 AND branch_id = $3
  RETURNING id
`;

export const LIST_DEPARTMENTS_SELECT_DEPARTMENTS_SQL = `
  SELECT id, branch_id, code, name, is_active
  FROM departments
  WHERE organization_id = $1 AND branch_id = $2 AND deleted_at IS NULL
  ORDER BY code ASC
`;

export const CREATE_DEPARTMENT_SELECT_DEPARTMENTS_SQL = `SELECT id FROM departments WHERE organization_id = $1 AND branch_id = $2 AND code = $3 LIMIT 1`;

export const CREATE_DEPARTMENT_INSERT_DEPARTMENTS_SQL = `
  INSERT INTO departments (id, organization_id, branch_id, code, name, is_active, created_at, updated_at)
  VALUES (gen_random_uuid(), $1, $2, $3, $4, true, NOW(), NOW())
  RETURNING id, branch_id, code, name, is_active
`;

export const UPDATE_DEPARTMENT_SELECT_DEPARTMENTS_SQL = `SELECT id, branch_id FROM departments WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL LIMIT 1`;

export const UPDATE_DEPARTMENT_UPDATE_DEPARTMENTS_SQL = `
  UPDATE departments
  SET name = COALESCE($3, name),
      is_active = COALESCE($4, is_active),
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
  RETURNING id, branch_id, code, name, is_active
`;

export const OVERVIEW_FIND_SUBSCRIPTION_SQL = `
  SELECT s.id, s.status::text AS status, s.current_period_end, s.trial_ends_at,
         p.code AS plan_code, p.name AS plan_name, p.billing_interval::text AS billing_interval
  FROM subscriptions s
  JOIN plans p ON p.id = s.plan_id
  WHERE s.organization_id = $1
  ORDER BY s.created_at DESC
  LIMIT 1
`;

export const OVERVIEW_COUNT_ACTIVE_STAFF_SQL = `
  SELECT count(*)::int AS count
  FROM memberships
  WHERE organization_id = $1 AND status IN ('INVITED', 'ACTIVE')
`;

export const OVERVIEW_LIST_LIMITS_SQL = `
  SELECT feature_code, limit_value
  FROM organization_entitlements
  WHERE organization_id = $1 AND feature_code IN ('limit.max_branches', 'limit.max_staff')
`;

export const OVERVIEW_COUNT_WHATSAPP_CHANNELS_SQL = `
  SELECT count(*)::int AS count
  FROM tenant_whatsapp_channels
  WHERE organization_id = $1 AND is_active = true
`;

export const OVERVIEW_COUNT_ACTIVE_WEBHOOKS_SQL = `
  SELECT count(*)::int AS count
  FROM webhook_endpoints
  WHERE organization_id = $1 AND is_active = true AND disabled_at IS NULL
`;

export const OVERVIEW_LIST_ALL_BRANCHES_SQL = `
  SELECT id, code, name, is_active, is_emergency_ready
  FROM branches
  WHERE organization_id = $1 AND deleted_at IS NULL
  ORDER BY created_at ASC
`;

export const OVERVIEW_LIST_EXPLICIT_BRANCHES_SQL = `
  SELECT id, code, name, is_active, is_emergency_ready
  FROM branches
  WHERE organization_id = $1 AND deleted_at IS NULL AND id = ANY($2::uuid[])
  ORDER BY created_at ASC
`;

export const OVERVIEW_APPOINTMENTS_TODAY_BY_BRANCH_SQL = `
  SELECT branch_id, count(*)::int AS count
  FROM appointments
  WHERE organization_id = $1
    AND starts_at >= (date_trunc('day', NOW() AT TIME ZONE $2) AT TIME ZONE $2)
    AND starts_at < ((date_trunc('day', NOW() AT TIME ZONE $2) + INTERVAL '1 day') AT TIME ZONE $2)
    AND status NOT IN ('CANCELLED', 'NO_SHOW')
  GROUP BY branch_id
`;

export const OVERVIEW_OPEN_INVOICES_BY_BRANCH_SQL = `
  SELECT branch_id, count(*)::int AS count
  FROM invoices
  WHERE organization_id = $1
    AND status IN ('ISSUED', 'PARTIALLY_PAID')
  GROUP BY branch_id
`;

export const OVERVIEW_REVENUE_30D_BY_BRANCH_SQL = `
  SELECT branch_id, COALESCE(SUM(amount), 0)::numeric(20,4)::text AS total
  FROM payments
  WHERE organization_id = $1
    AND status = 'SUCCEEDED'
    AND COALESCE(succeeded_at, created_at) >= NOW() - INTERVAL '30 days'
  GROUP BY branch_id
`;

export const OVERVIEW_LOW_STOCK_BY_BRANCH_SQL = `
  SELECT branch_id, count(*)::int AS count
  FROM (
    SELECT w.branch_id, sb.product_variant_id
    FROM stock_balances sb
    JOIN warehouses w
      ON w.id = sb.warehouse_id AND w.organization_id = sb.organization_id
    JOIN product_variants pv
      ON pv.id = sb.product_variant_id AND pv.organization_id = sb.organization_id
    WHERE sb.organization_id = $1
      AND w.branch_id IS NOT NULL
      AND w.is_active = true
      AND w.deleted_at IS NULL
      AND pv.is_active = true
      AND pv.deleted_at IS NULL
      AND pv.reorder_level IS NOT NULL
    GROUP BY w.branch_id, sb.product_variant_id, pv.reorder_level
    HAVING SUM(sb.quantity_on_hand) <= pv.reorder_level
  ) low_stock
  GROUP BY branch_id
`;
