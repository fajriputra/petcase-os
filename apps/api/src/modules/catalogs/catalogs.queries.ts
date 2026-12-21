export const LIST_SPECIES_SELECT_SPECIES_SQL = `SELECT id, code, name, is_active FROM species WHERE is_active = true ORDER BY name ASC`;

export const LIST_BREEDS_SELECT_BREEDS_SQL = `
  SELECT id, species_id, name, is_active
  FROM breeds
  WHERE species_id = $1 AND is_active = true
  ORDER BY name ASC
`;

export const LIST_CURRENCIES_SELECT_CURRENCIES_SQL = `
  SELECT code, name, symbol, decimal_places, is_active
  FROM currencies
  WHERE is_active = true
  ORDER BY code ASC
`;

export const CREATE_DIAGNOSIS_SELECT_DIAGNOSIS_CATALOG_SQL = `
  SELECT id FROM diagnosis_catalog
  WHERE organization_id = $1 AND COALESCE(code_system, '') = $2 AND code = $3
  LIMIT 1
`;

export const CREATE_DIAGNOSIS_INSERT_DIAGNOSIS_CATALOG_SQL = `
  INSERT INTO diagnosis_catalog (
    id, organization_id, code_system, code, display_name, is_active, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, true, NOW(), NOW())
  RETURNING id, organization_id, code_system, code, display_name, is_active
`;

export const LIST_OBSERVATION_TYPES_SELECT_OBSERVATION_TYPES_SQL = `
  SELECT id, organization_id, code, display_name, default_unit, value_kind, is_active
  FROM observation_types
  WHERE (organization_id IS NULL OR organization_id = $1) AND is_active = true
  ORDER BY organization_id NULLS FIRST, code ASC
`;

export const CREATE_OBSERVATION_TYPE_SELECT_OBSERVATION_TYPES_SQL = `SELECT id FROM observation_types WHERE organization_id = $1 AND code = $2 LIMIT 1`;

export const CREATE_OBSERVATION_TYPE_INSERT_OBSERVATION_TYPES_SQL = `
  INSERT INTO observation_types (
    id, organization_id, code, display_name, default_unit, value_kind, is_active, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, true, NOW(), NOW())
  RETURNING id, organization_id, code, display_name, default_unit, value_kind, is_active
`;

export const LIST_PROCEDURES_SELECT_PROCEDURE_CATALOG_SQL = `
  SELECT id, code, name, category, default_price::text, currency_code, is_active
  FROM procedure_catalog
  WHERE organization_id = $1
  ORDER BY code ASC
`;

export const CREATE_PROCEDURE_SELECT_PROCEDURE_CATALOG_SQL = `SELECT id FROM procedure_catalog WHERE organization_id = $1 AND code = $2 LIMIT 1`;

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
  SET name = COALESCE($3, name),
      category = COALESCE($4, category),
      default_price = COALESCE($5::numeric, default_price),
      is_active = COALESCE($6, is_active),
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
  RETURNING id, code, name, category, default_price::text, currency_code, is_active
`;

export const LIST_SERVICES_SELECT_SERVICES_SQL = `
  SELECT id, code, name, category, duration_minutes, default_price::text,
         currency_code, tax_rate_id, is_active
  FROM services
  WHERE organization_id = $1 AND deleted_at IS NULL
  ORDER BY code ASC
`;

export const CREATE_SERVICE_SELECT_SERVICES_SQL = `SELECT id FROM services WHERE organization_id = $1 AND code = $2 AND deleted_at IS NULL LIMIT 1`;

export const CREATE_SERVICE_SELECT_TAX_RATES_SQL = `SELECT id FROM tax_rates WHERE id = $1 AND organization_id = $2 LIMIT 1`;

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
  SET name = COALESCE($3, name),
      category = COALESCE($4, category),
      duration_minutes = COALESCE($5, duration_minutes),
      default_price = COALESCE($6::numeric, default_price),
      tax_rate_id = CASE WHEN $7::boolean THEN NULL ELSE COALESCE($8::uuid, tax_rate_id) END,
      is_active = COALESCE($9, is_active),
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
  RETURNING id, code, name, category, duration_minutes, default_price::text,
            currency_code, tax_rate_id, is_active
`;

export const LIST_RESOURCES_SELECT_RESOURCES_SQL = `
  SELECT id, branch_id, type, code, name, staff_user_id, is_active
  FROM resources
  WHERE organization_id = $1 AND branch_id = $2 AND deleted_at IS NULL
  ORDER BY type ASC, code ASC
`;

export const CREATE_RESOURCE_SELECT_RESOURCES_SQL = `
  SELECT id FROM resources
  WHERE organization_id = $1 AND branch_id = $2 AND code = $3 AND deleted_at IS NULL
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
  SET name = COALESCE($4, name),
      is_active = COALESCE($5, is_active),
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2 AND branch_id = $3 AND deleted_at IS NULL
  RETURNING id, branch_id, type, code, name, staff_user_id, is_active
`;

export const GET_RESOURCE_AVAILABILITY_SELECT_RESOURCES_SQL = `
  SELECT id FROM resources
  WHERE id = $1 AND organization_id = $2 AND branch_id = $3 AND deleted_at IS NULL
  LIMIT 1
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

export const LIST_UNITS_OF_MEASURE_SELECT_UNITS_OF_MEASURE_SQL = `SELECT id, code, name, is_fractional FROM units_of_measure WHERE organization_id = $1 ORDER BY code ASC`;

export const CREATE_UNIT_OF_MEASURE_SELECT_UNITS_OF_MEASURE_SQL = `SELECT id FROM units_of_measure WHERE organization_id = $1 AND code = $2 LIMIT 1`;

export const CREATE_UNIT_OF_MEASURE_INSERT_UNITS_OF_MEASURE_SQL = `
  INSERT INTO units_of_measure (
    id, organization_id, code, name, is_fractional, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, NOW(), NOW())
  RETURNING id, code, name, is_fractional
`;

export const LIST_PRODUCT_CATEGORIES_SELECT_PRODUCT_CATEGORIES_SQL = `
  SELECT id, parent_id, code, name, is_active
  FROM product_categories
  WHERE organization_id = $1 AND deleted_at IS NULL
  ORDER BY code ASC
`;

export const CREATE_PRODUCT_CATEGORY_SELECT_PRODUCT_CATEGORIES_SQL = `SELECT id FROM product_categories WHERE organization_id = $1 AND code = $2 AND deleted_at IS NULL LIMIT 1`;

export const CREATE_PRODUCT_CATEGORY_SELECT_PRODUCT_CATEGORIES_2_SQL = `SELECT id FROM product_categories WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL LIMIT 1`;

export const CREATE_PRODUCT_CATEGORY_INSERT_PRODUCT_CATEGORIES_SQL = `
  INSERT INTO product_categories (
    id, organization_id, parent_id, code, name, is_active, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, true, NOW(), NOW())
  RETURNING id, parent_id, code, name, is_active
`;

export const UPDATE_PRODUCT_CATEGORY_UPDATE_PRODUCT_CATEGORIES_SQL = `
  UPDATE product_categories
  SET name = COALESCE($3, name),
      is_active = COALESCE($4, is_active),
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
  RETURNING id, parent_id, code, name, is_active
`;

export const LIST_TAX_RATES_SELECT_TAX_RATES_SQL = `
  SELECT id, code, name, country_code, rate_percent::text, is_inclusive,
         effective_from, effective_until, is_active
  FROM tax_rates
  WHERE organization_id = $1
  ORDER BY effective_from DESC, code ASC
`;

export const CREATE_TAX_RATE_SELECT_TAX_RATES_SQL = `
  SELECT id FROM tax_rates
  WHERE organization_id = $1 AND code = $2 AND effective_from = $3::date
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
  SET name = COALESCE($3, name),
      effective_until = CASE
        WHEN $4::boolean THEN NULL
        ELSE COALESCE($5::date, effective_until)
      END,
      is_active = COALESCE($6, is_active),
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
  RETURNING id, code, name, country_code, rate_percent::text, is_inclusive,
            effective_from, effective_until, is_active
`;
