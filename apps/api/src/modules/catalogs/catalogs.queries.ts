export const LIST_SPECIES_SELECT_SPECIES_SQL = `
  SELECT s.id, s.code, s.name, s.is_active,
         (SELECT COUNT(*)::int FROM breeds b WHERE b.species_id = s.id AND b.is_active = true) AS breed_count
  FROM species s
  WHERE s.is_active = true
  ORDER BY s.name ASC
`;

export function buildListSpeciesSql(whereClause: string): string {
  return `
    SELECT s.id, s.code, s.name, s.is_active,
           (SELECT COUNT(*)::int FROM breeds b WHERE b.species_id = s.id AND b.is_active = true) AS breed_count
    FROM species s
    WHERE ${whereClause}
    ORDER BY s.name ASC
  `;
}

export const GET_SPECIES_BY_ID_SQL = `
  SELECT id FROM species WHERE id = $1 AND is_active = true LIMIT 1
`;

export const LIST_BREEDS_SELECT_BREEDS_SQL = `
  SELECT id, species_id, name, is_active
  FROM breeds
  WHERE species_id = $1 AND is_active = true
  ORDER BY name ASC
`;

export function buildListBreedsSql(whereClause: string): string {
  return `
    SELECT id, species_id, name, is_active
    FROM breeds
    WHERE ${whereClause}
    ORDER BY name ASC
  `;
}

export function buildListDiagnosesSql(whereClause: string): string {
  return `
    SELECT id, organization_id, code_system, code, display_name, is_active
    FROM diagnosis_catalog
    WHERE ${whereClause}
    ORDER BY organization_id NULLS FIRST, code ASC
  `;
}

export const LIST_CURRENCIES_SELECT_CURRENCIES_SQL = `
  SELECT code, name, symbol, decimal_places, is_active
  FROM currencies
  WHERE is_active = true
  ORDER BY code ASC
`;

export const GET_ORG_LOCALE_DEFAULTS_SQL = `
  SELECT COALESCE(NULLIF(TRIM(currency_code), ''), 'IDR') AS currency_code,
         COALESCE(NULLIF(TRIM(country_code), ''), 'ID') AS country_code
  FROM organizations
  WHERE id = $1
  LIMIT 1
`;

// === Diagnoses ===

export const CREATE_DIAGNOSIS_SELECT_DIAGNOSIS_CATALOG_SQL = `
  SELECT id FROM diagnosis_catalog
  WHERE organization_id = $1
    AND UPPER(TRIM(COALESCE(code_system, ''))) = UPPER(TRIM($2))
    AND UPPER(TRIM(code)) = UPPER(TRIM($3))
  LIMIT 1
`;

export const CREATE_DIAGNOSIS_INSERT_DIAGNOSIS_CATALOG_SQL = `
  INSERT INTO diagnosis_catalog (
    id, organization_id, code_system, code, display_name, is_active, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, true, NOW(), NOW())
  RETURNING id, organization_id, code_system, code, display_name, is_active
`;

export const GET_DIAGNOSIS_BY_ID_SQL = `
  SELECT id, organization_id, code_system, code, display_name, is_active
  FROM diagnosis_catalog
  WHERE id = $1
  LIMIT 1
`;

export const CHECK_DUP_DIAGNOSIS_EXCLUDING_ID_SQL = `
  SELECT id FROM diagnosis_catalog
  WHERE organization_id = $1
    AND UPPER(TRIM(COALESCE(code_system, ''))) = UPPER(TRIM($2))
    AND UPPER(TRIM(code)) = UPPER(TRIM($3))
    AND id <> $4
  LIMIT 1
`;

export const UPDATE_DIAGNOSIS_SQL = `
  UPDATE diagnosis_catalog
  SET code_system = $3,
      code = $4,
      display_name = COALESCE($5, display_name),
      is_active = COALESCE($6, is_active),
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
  RETURNING id, organization_id, code_system, code, display_name, is_active
`;

export const CHECK_DIAGNOSIS_USAGE_SQL = `
  SELECT 1 AS used
  FROM encounter_diagnoses
  WHERE diagnosis_id = $1 AND organization_id = $2
  LIMIT 1
`;

export const DELETE_DIAGNOSIS_SQL = `
  DELETE FROM diagnosis_catalog
  WHERE id = $1 AND organization_id = $2
  RETURNING id
`;

// === Observation Types ===

export const LIST_OBSERVATION_TYPES_SELECT_OBSERVATION_TYPES_SQL = `
  SELECT id, organization_id, code, display_name, default_unit, value_kind, is_active
  FROM observation_types
  WHERE (organization_id IS NULL OR organization_id = $1) AND is_active = true
  ORDER BY organization_id NULLS FIRST, code ASC
`;

export function buildListObservationTypesSql(whereClause: string): string {
  return `
    SELECT id, organization_id, code, display_name, default_unit, value_kind, is_active
    FROM observation_types
    WHERE ${whereClause}
    ORDER BY organization_id NULLS FIRST, code ASC
  `;
}

export const CREATE_OBSERVATION_TYPE_SELECT_OBSERVATION_TYPES_SQL = `
  SELECT id FROM observation_types
  WHERE organization_id = $1 AND UPPER(TRIM(code)) = UPPER(TRIM($2))
  LIMIT 1
`;

export const CREATE_OBSERVATION_TYPE_INSERT_OBSERVATION_TYPES_SQL = `
  INSERT INTO observation_types (
    id, organization_id, code, display_name, default_unit, value_kind, is_active, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, true, NOW(), NOW())
  RETURNING id, organization_id, code, display_name, default_unit, value_kind, is_active
`;

export const GET_OBSERVATION_TYPE_BY_ID_SQL = `
  SELECT id, organization_id, code, display_name, default_unit, value_kind, is_active
  FROM observation_types
  WHERE id = $1
  LIMIT 1
`;

export const CHECK_DUP_OBSERVATION_TYPE_EXCLUDING_ID_SQL = `
  SELECT id FROM observation_types
  WHERE organization_id = $1
    AND UPPER(TRIM(code)) = UPPER(TRIM($2))
    AND id <> $3
  LIMIT 1
`;

export const UPDATE_OBSERVATION_TYPE_SQL = `
  UPDATE observation_types
  SET code = COALESCE($3, code),
      display_name = COALESCE($4, display_name),
      default_unit = CASE WHEN $5::boolean THEN NULL ELSE COALESCE($6, default_unit) END,
      value_kind = COALESCE($7, value_kind),
      is_active = COALESCE($8, is_active),
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
  RETURNING id, organization_id, code, display_name, default_unit, value_kind, is_active
`;

export const CHECK_OBSERVATION_TYPE_USAGE_SQL = `
  SELECT 1 AS used
  FROM observations
  WHERE observation_type_id = $1 AND organization_id = $2
  LIMIT 1
`;

export const DELETE_OBSERVATION_TYPE_SQL = `
  DELETE FROM observation_types
  WHERE id = $1 AND organization_id = $2
  RETURNING id
`;

// === Procedures ===

export const LIST_PROCEDURES_SELECT_PROCEDURE_CATALOG_SQL = `
  SELECT id, code, name, category, default_price::text, currency_code, is_active
  FROM procedure_catalog
  WHERE organization_id = $1
  ORDER BY code ASC
`;

export function buildListProceduresSql(whereClause: string): string {
  return `
    SELECT id, code, name, category, default_price::text, currency_code, is_active
    FROM procedure_catalog
    WHERE ${whereClause}
    ORDER BY code ASC
  `;
}

export const CREATE_PROCEDURE_SELECT_PROCEDURE_CATALOG_SQL = `
  SELECT id FROM procedure_catalog
  WHERE organization_id = $1 AND UPPER(TRIM(code)) = UPPER(TRIM($2))
  LIMIT 1
`;

export const CHECK_DUP_PROCEDURE_EXCLUDING_ID_SQL = `
  SELECT id FROM procedure_catalog
  WHERE organization_id = $1 AND UPPER(TRIM(code)) = UPPER(TRIM($2)) AND id <> $3
  LIMIT 1
`;

export const CREATE_PROCEDURE_INSERT_PROCEDURE_CATALOG_SQL = `
  INSERT INTO procedure_catalog (
    id, organization_id, code, name, category, default_price, currency_code,
    is_active, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5::numeric, $6, true, NOW(), NOW())
  RETURNING id, code, name, category, default_price::text, currency_code, is_active
`;

export const UPDATE_PROCEDURE_UPDATE_PROCEDURE_CATALOG_SQL = `
  UPDATE procedure_catalog
  SET code = COALESCE($3, code),
      name = COALESCE($4, name),
      category = CASE WHEN $5::boolean THEN NULL ELSE COALESCE($6, category) END,
      default_price = COALESCE($7::numeric, default_price),
      is_active = COALESCE($8, is_active),
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
  RETURNING id, code, name, category, default_price::text, currency_code, is_active
`;

export const GET_PROCEDURE_BY_ID_SQL = `
  SELECT id FROM procedure_catalog
  WHERE id = $1 AND organization_id = $2
  LIMIT 1
`;

export const CHECK_PROCEDURE_USAGE_SQL = `
  SELECT 1 AS used
  FROM (
    SELECT 1 FROM procedure_executions WHERE procedure_id = $1 AND organization_id = $2
    UNION ALL
    SELECT 1 FROM treatment_plan_items WHERE procedure_id = $1 AND organization_id = $2
  ) refs
  LIMIT 1
`;

export const DELETE_PROCEDURE_SQL = `
  DELETE FROM procedure_catalog
  WHERE id = $1 AND organization_id = $2
  RETURNING id
`;

// === Services ===

export const LIST_SERVICES_SELECT_SERVICES_SQL = `
  SELECT s.id, s.code, s.name, s.category, s.duration_minutes, s.default_price::text,
         s.currency_code, s.tax_rate_id,
         tr.code AS tax_rate_code, tr.name AS tax_rate_name, tr.rate_percent::text AS tax_rate_percent,
         s.is_active
  FROM services s
  LEFT JOIN tax_rates tr
    ON tr.id = s.tax_rate_id AND tr.organization_id = s.organization_id
  WHERE s.organization_id = $1 AND s.deleted_at IS NULL
  ORDER BY s.code ASC
`;

export function buildListServicesSql(whereClause: string): string {
  return `
    SELECT s.id, s.code, s.name, s.category, s.duration_minutes, s.default_price::text,
           s.currency_code, s.tax_rate_id,
           tr.code AS tax_rate_code, tr.name AS tax_rate_name, tr.rate_percent::text AS tax_rate_percent,
           s.is_active
    FROM services s
    LEFT JOIN tax_rates tr
      ON tr.id = s.tax_rate_id AND tr.organization_id = s.organization_id
    WHERE ${whereClause}
    ORDER BY s.code ASC
  `;
}

export const CREATE_SERVICE_SELECT_SERVICES_SQL = `
  SELECT id FROM services
  WHERE organization_id = $1 AND UPPER(TRIM(code)) = UPPER(TRIM($2))
  LIMIT 1
`;

export const CHECK_DUP_SERVICE_EXCLUDING_ID_SQL = `
  SELECT id FROM services
  WHERE organization_id = $1
    AND UPPER(TRIM(code)) = UPPER(TRIM($2))
    AND id <> $3
  LIMIT 1
`;

export const CREATE_SERVICE_SELECT_TAX_RATES_SQL = `
  SELECT id, is_active FROM tax_rates WHERE id = $1 AND organization_id = $2 LIMIT 1
`;

export const CREATE_SERVICE_INSERT_SERVICES_SQL = `
  INSERT INTO services (
    id, organization_id, code, name, category, duration_minutes,
    default_price, currency_code, tax_rate_id, is_active, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6::numeric, $7, $8, true, NOW(), NOW())
  RETURNING id, code, name, category, duration_minutes, default_price::text,
            currency_code, tax_rate_id, is_active
`;

export const UPDATE_SERVICE_UPDATE_SERVICES_SQL = `
  UPDATE services
  SET code = COALESCE($3, code),
      name = COALESCE($4, name),
      category = COALESCE($5, category),
      duration_minutes = COALESCE($6, duration_minutes),
      default_price = COALESCE($7::numeric, default_price),
      tax_rate_id = CASE WHEN $8::boolean THEN NULL ELSE COALESCE($9::uuid, tax_rate_id) END,
      is_active = COALESCE($10, is_active),
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
  RETURNING id, code, name, category, duration_minutes, default_price::text,
            currency_code, tax_rate_id, is_active
`;

export const GET_SERVICE_BY_ID_SQL = `
  SELECT id, tax_rate_id FROM services
  WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
  LIMIT 1
`;

export const CHECK_SERVICE_USAGE_SQL = `
  SELECT 1 AS used
  FROM (
    SELECT 1 FROM appointment_services WHERE service_id = $1 AND organization_id = $2
    UNION ALL
    SELECT 1 FROM grooming_bookings WHERE service_id = $1 AND organization_id = $2
    UNION ALL
    SELECT 1 FROM public_booking_requests WHERE service_id = $1 AND organization_id = $2
  ) refs
  LIMIT 1
`;

export const DELETE_SERVICE_SQL = `
  DELETE FROM services
  WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
  RETURNING id
`;

// === Resources ===

export const LIST_RESOURCES_SELECT_RESOURCES_SQL = `
  SELECT r.id, r.branch_id, r.type, r.code, r.name, r.staff_user_id,
         u.full_name AS staff_name, r.is_active
  FROM resources r
  LEFT JOIN users u ON u.id = r.staff_user_id
  WHERE r.organization_id = $1 AND r.branch_id = $2 AND r.deleted_at IS NULL
  ORDER BY r.type ASC, r.code ASC
`;

export function buildListResourcesSql(whereClause: string): string {
  return `
    SELECT r.id, r.branch_id, r.type, r.code, r.name, r.staff_user_id,
           u.full_name AS staff_name, r.is_active
    FROM resources r
    LEFT JOIN users u ON u.id = r.staff_user_id
    WHERE ${whereClause}
    ORDER BY r.type ASC, r.code ASC
  `;
}

export const CHECK_ACTIVE_ORG_MEMBER_SQL = `
  SELECT m.id
  FROM memberships m
  WHERE m.organization_id = $1
    AND m.user_id = $3
    AND m.status = 'ACTIVE'::"MembershipStatus"
    AND (
      m.branch_scope_mode = 'ALL_BRANCHES'
      OR EXISTS (
        SELECT 1
        FROM membership_branches mb
        WHERE mb.organization_id = m.organization_id
          AND mb.membership_id = m.id
          AND mb.branch_id = $2::uuid
      )
    )
  LIMIT 1
`;

export const LIST_ACTIVE_ORG_STAFF_OPTIONS_SQL = `
  SELECT DISTINCT u.id AS user_id, u.full_name, u.email
  FROM memberships m
  JOIN users u ON u.id = m.user_id
  WHERE m.organization_id = $1
    AND m.status = 'ACTIVE'::"MembershipStatus"
    AND (
      m.branch_scope_mode = 'ALL_BRANCHES'
      OR EXISTS (
        SELECT 1
        FROM membership_branches mb
        WHERE mb.organization_id = m.organization_id
          AND mb.membership_id = m.id
          AND mb.branch_id = $2::uuid
      )
    )
  ORDER BY u.full_name ASC
`;

export const CREATE_RESOURCE_SELECT_RESOURCES_SQL = `
  SELECT id FROM resources
  WHERE organization_id = $1
    AND branch_id = $2
    AND UPPER(TRIM(code)) = UPPER(TRIM($3))
  LIMIT 1
`;

export const CHECK_DUP_RESOURCE_EXCLUDING_ID_SQL = `
  SELECT id FROM resources
  WHERE organization_id = $1
    AND branch_id = $2
    AND UPPER(TRIM(code)) = UPPER(TRIM($3))
    AND id <> $4
  LIMIT 1
`;

export const GET_RESOURCE_BY_ID_SQL = `
  SELECT id, type::text AS type, code, name, staff_user_id, is_active
  FROM resources
  WHERE id = $1 AND organization_id = $2 AND branch_id = $3 AND deleted_at IS NULL
  LIMIT 1
`;

export const CREATE_RESOURCE_INSERT_RESOURCES_SQL = `
  INSERT INTO resources (
    id, organization_id, branch_id, type, code, name, staff_user_id,
    is_active, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3::"ResourceType", $4, $5, $6, true, NOW(), NOW())
  RETURNING id, branch_id, type, code, name, staff_user_id, is_active
`;

export const UPDATE_RESOURCE_UPDATE_RESOURCES_SQL = `
  UPDATE resources
  SET type = COALESCE($4::"ResourceType", type),
      code = COALESCE($5, code),
      name = COALESCE($6, name),
      is_active = COALESCE($7, is_active),
      staff_user_id = CASE WHEN $8::boolean THEN NULL ELSE COALESCE($9::uuid, staff_user_id) END,
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2 AND branch_id = $3 AND deleted_at IS NULL
  RETURNING id, branch_id, type, code, name, staff_user_id, is_active
`;

export const GET_RESOURCE_AVAILABILITY_SELECT_RESOURCES_SQL = `
  SELECT id FROM resources
  WHERE id = $1 AND organization_id = $2 AND branch_id = $3 AND deleted_at IS NULL
  LIMIT 1
`;

export const CHECK_RESOURCE_USAGE_SQL = `
  SELECT 1 AS used
  FROM (
    SELECT 1 FROM appointment_resources WHERE resource_id = $1 AND organization_id = $2
    UNION ALL
    SELECT 1 FROM surgeries WHERE operating_room_id = $1 AND organization_id = $2
    UNION ALL
    SELECT 1 FROM grooming_bookings WHERE station_resource_id = $1 AND organization_id = $2
  ) refs
  LIMIT 1
`;

export const DELETE_RESOURCE_SQL = `
  DELETE FROM resources
  WHERE id = $1 AND organization_id = $2 AND branch_id = $3 AND deleted_at IS NULL
  RETURNING id
`;

export const GET_RESOURCE_AVAILABILITY_SELECT_RESOURCE_AVAILABILITIES_SQL = `
  SELECT id, resource_id, day_of_week, specific_date, start_time, end_time, is_available
  FROM resource_availabilities
  WHERE organization_id = $1 AND resource_id = $2
  ORDER BY day_of_week ASC NULLS LAST, specific_date ASC NULLS LAST, start_time ASC
`;

export const REPLACE_RESOURCE_AVAILABILITY_DELETE_RESOURCE_AVAILABILITIES_SQL = `DELETE FROM resource_availabilities WHERE organization_id = $1 AND resource_id = $2`;

export const REPLACE_RESOURCE_AVAILABILITY_INSERT_RESOURCE_AVAILABILITIES_SQL = `
  INSERT INTO resource_availabilities (
    id, organization_id, resource_id, day_of_week, specific_date,
    start_time, end_time, is_available, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4::date, $5, $6, $7, NOW(), NOW())
`;

// === Units of Measure ===

export const LIST_UNITS_OF_MEASURE_SELECT_UNITS_OF_MEASURE_SQL = `SELECT id, code, name, is_fractional FROM units_of_measure WHERE organization_id = $1 ORDER BY code ASC`;

export function buildListUnitsOfMeasureSql(whereClause: string): string {
  return `SELECT id, code, name, is_fractional FROM units_of_measure WHERE ${whereClause} ORDER BY code ASC`;
}

export const CREATE_UNIT_OF_MEASURE_SELECT_UNITS_OF_MEASURE_SQL = `
  SELECT id FROM units_of_measure
  WHERE organization_id = $1 AND UPPER(TRIM(code)) = UPPER(TRIM($2))
  LIMIT 1
`;

export const CHECK_DUP_UOM_EXCLUDING_ID_SQL = `
  SELECT id FROM units_of_measure
  WHERE organization_id = $1 AND UPPER(TRIM(code)) = UPPER(TRIM($2)) AND id <> $3
  LIMIT 1
`;

export const CREATE_UNIT_OF_MEASURE_INSERT_UNITS_OF_MEASURE_SQL = `
  INSERT INTO units_of_measure (
    id, organization_id, code, name, is_fractional, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, NOW(), NOW())
  RETURNING id, code, name, is_fractional
`;

export const UPDATE_UNIT_OF_MEASURE_SQL = `
  UPDATE units_of_measure
  SET code = COALESCE($3, code),
      name = COALESCE($4, name),
      is_fractional = COALESCE($5, is_fractional),
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
  RETURNING id, code, name, is_fractional
`;

export const GET_UOM_BY_ID_SQL = `
  SELECT id, is_fractional FROM units_of_measure
  WHERE id = $1 AND organization_id = $2
  LIMIT 1
`;

export const CHECK_UOM_FRACTIONAL_USAGE_SQL = `
  SELECT 1 AS used
  FROM (
    SELECT 1
    FROM stock_balances sb
    JOIN product_variants pv
      ON pv.id = sb.product_variant_id AND pv.organization_id = sb.organization_id
    WHERE pv.organization_id = $2
      AND pv.unit_of_measure_id = $1
      AND (
        sb.quantity_on_hand <> TRUNC(sb.quantity_on_hand)
        OR sb.quantity_reserved <> TRUNC(sb.quantity_reserved)
      )
    UNION ALL
    SELECT 1
    FROM prescription_items pi
    WHERE pi.organization_id = $2
      AND pi.unit_of_measure_id = $1
      AND (
        pi.quantity_prescribed <> TRUNC(pi.quantity_prescribed)
        OR pi.quantity_dispensed <> TRUNC(pi.quantity_dispensed)
      )
  ) refs
  LIMIT 1
`;

export const CHECK_UOM_USAGE_SQL = `
  SELECT 1 AS used
  FROM (
    SELECT 1 FROM product_variants WHERE unit_of_measure_id = $1 AND organization_id = $2
    UNION ALL
    SELECT 1 FROM prescription_items WHERE unit_of_measure_id = $1 AND organization_id = $2
  ) refs
  LIMIT 1
`;

export const DELETE_UNIT_OF_MEASURE_SQL = `
  DELETE FROM units_of_measure
  WHERE id = $1 AND organization_id = $2
  RETURNING id
`;

// === Product Categories ===

export const LIST_PRODUCT_CATEGORIES_SELECT_PRODUCT_CATEGORIES_SQL = `
  SELECT pc.id, pc.parent_id, p.code AS parent_code, p.name AS parent_name,
         pc.code, pc.name, pc.is_active
  FROM product_categories pc
  LEFT JOIN product_categories p
    ON p.id = pc.parent_id AND p.organization_id = pc.organization_id AND p.deleted_at IS NULL
  WHERE pc.organization_id = $1 AND pc.deleted_at IS NULL
  ORDER BY pc.code ASC
`;

export function buildListProductCategoriesSql(whereClause: string): string {
  return `
    SELECT pc.id, pc.parent_id, p.code AS parent_code, p.name AS parent_name,
           pc.code, pc.name, pc.is_active
    FROM product_categories pc
    LEFT JOIN product_categories p
      ON p.id = pc.parent_id AND p.organization_id = pc.organization_id AND p.deleted_at IS NULL
    WHERE ${whereClause}
    ORDER BY pc.code ASC
  `;
}

export const CREATE_PRODUCT_CATEGORY_SELECT_PRODUCT_CATEGORIES_SQL = `
  SELECT id FROM product_categories
  WHERE organization_id = $1 AND UPPER(TRIM(code)) = UPPER(TRIM($2))
  LIMIT 1
`;

export const CHECK_DUP_PRODUCT_CATEGORY_EXCLUDING_ID_SQL = `
  SELECT id FROM product_categories
  WHERE organization_id = $1
    AND UPPER(TRIM(code)) = UPPER(TRIM($2))
    AND id <> $3
  LIMIT 1
`;

export const CREATE_PRODUCT_CATEGORY_SELECT_PRODUCT_CATEGORIES_2_SQL = `
  SELECT id, is_active FROM product_categories
  WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
  LIMIT 1
`;

export const CHECK_PRODUCT_CATEGORY_CYCLE_SQL = `
  WITH RECURSIVE ancestors AS (
    SELECT id, parent_id
    FROM product_categories
    WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
    UNION ALL
    SELECT pc.id, pc.parent_id
    FROM product_categories pc
    INNER JOIN ancestors a ON pc.id = a.parent_id
    WHERE pc.organization_id = $2 AND pc.deleted_at IS NULL
  )
  SELECT id FROM ancestors WHERE id = $3 LIMIT 1
`;

export const CREATE_PRODUCT_CATEGORY_INSERT_PRODUCT_CATEGORIES_SQL = `
  INSERT INTO product_categories (
    id, organization_id, parent_id, code, name, is_active, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, true, NOW(), NOW())
  RETURNING id, parent_id, code, name, is_active
`;

export const UPDATE_PRODUCT_CATEGORY_UPDATE_PRODUCT_CATEGORIES_SQL = `
  UPDATE product_categories
  SET code = COALESCE($3, code),
      name = COALESCE($4, name),
      parent_id = CASE WHEN $5::boolean THEN NULL ELSE COALESCE($6::uuid, parent_id) END,
      is_active = COALESCE($7, is_active),
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
  RETURNING id, parent_id, code, name, is_active
`;

export const CHECK_PRODUCT_CATEGORY_USAGE_SQL = `
  SELECT 1 AS used
  FROM (
    SELECT 1 FROM products WHERE category_id = $1 AND organization_id = $2
    UNION ALL
    SELECT 1 FROM product_categories WHERE parent_id = $1 AND organization_id = $2
  ) refs
  LIMIT 1
`;

export const DELETE_PRODUCT_CATEGORY_SQL = `
  DELETE FROM product_categories
  WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
  RETURNING id
`;

// === Tax Rates ===

export const LIST_TAX_RATES_SELECT_TAX_RATES_SQL = `
  SELECT id, code, name, country_code, rate_percent::text, is_inclusive,
         effective_from, effective_until, is_active
  FROM tax_rates
  WHERE organization_id = $1
  ORDER BY effective_from DESC, code ASC
`;

export function buildListTaxRatesSql(whereClause: string): string {
  return `
    SELECT id, code, name, country_code, rate_percent::text, is_inclusive,
           effective_from, effective_until, is_active
    FROM tax_rates
    WHERE ${whereClause}
    ORDER BY effective_from DESC, code ASC
  `;
}

export const CHECK_TAX_RATE_CODE_EXISTS_SQL = `
  SELECT id FROM tax_rates
  WHERE organization_id = $1 AND UPPER(TRIM(code)) = UPPER(TRIM($2))
  LIMIT 1
`;

export const CREATE_TAX_RATE_SELECT_TAX_RATES_SQL = `
  SELECT id FROM tax_rates
  WHERE organization_id = $1
    AND UPPER(TRIM(code)) = UPPER(TRIM($2))
    AND effective_from = $3::date
  LIMIT 1
`;

export const CHECK_OVERLAPPING_ACTIVE_TAX_RATE_SQL = `
  SELECT id FROM tax_rates
  WHERE organization_id = $1
    AND UPPER(TRIM(code)) = UPPER(TRIM($2))
    AND is_active = true
    AND ($5::uuid IS NULL OR id <> $5::uuid)
    AND effective_from <= COALESCE($4::date, '9999-12-31'::date)
    AND COALESCE(effective_until, '9999-12-31'::date) >= $3::date
  LIMIT 1
`;

export const GET_TAX_RATE_BY_ID_SQL = `
  SELECT id, code, name, country_code, rate_percent::text, is_inclusive,
         effective_from, effective_until, is_active
  FROM tax_rates
  WHERE id = $1 AND organization_id = $2
  LIMIT 1
`;

export const CHECK_DUP_TAX_RATE_EXCLUDING_ID_SQL = `
  SELECT id FROM tax_rates
  WHERE organization_id = $1
    AND UPPER(TRIM(code)) = UPPER(TRIM($2))
    AND effective_from = $3::date
    AND id <> $4
  LIMIT 1
`;

export const CREATE_TAX_RATE_INSERT_TAX_RATES_SQL = `
  INSERT INTO tax_rates (
    id, organization_id, code, name, country_code, rate_percent,
    is_inclusive, effective_from, effective_until, is_active, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, $5::numeric,
    $6, $7::date, $8::date, true, NOW(), NOW()
  )
  RETURNING id, code, name, country_code, rate_percent::text, is_inclusive,
            effective_from, effective_until, is_active
`;

export const UPDATE_TAX_RATE_UPDATE_TAX_RATES_SQL = `
  UPDATE tax_rates
  SET code = COALESCE($3, code),
      name = COALESCE($4, name),
      country_code = COALESCE($5, country_code),
      rate_percent = COALESCE($6::numeric, rate_percent),
      is_inclusive = COALESCE($7, is_inclusive),
      effective_from = COALESCE($8::date, effective_from),
      effective_until = CASE
        WHEN $9::boolean THEN NULL
        ELSE COALESCE($10::date, effective_until)
      END,
      is_active = COALESCE($11, is_active),
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
  RETURNING id, code, name, country_code, rate_percent::text, is_inclusive,
            effective_from, effective_until, is_active
`;

export const CHECK_TAX_RATE_USAGE_SQL = `
  SELECT 1 AS used
  FROM (
    SELECT 1 FROM services WHERE tax_rate_id = $1 AND organization_id = $2
    UNION ALL
    SELECT 1 FROM product_variants WHERE tax_rate_id = $1 AND organization_id = $2
    UNION ALL
    SELECT 1 FROM invoice_lines WHERE tax_rate_id = $1 AND organization_id = $2
  ) refs
  LIMIT 1
`;

export const DELETE_TAX_RATE_SQL = `
  DELETE FROM tax_rates
  WHERE id = $1 AND organization_id = $2
  RETURNING id
`;
