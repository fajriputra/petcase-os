export const GET_BY_ID_SELECT_CUSTOMERS_SQL = `
  SELECT id, organization_id, code, full_name, email, phone, notes,
         is_active, is_pseudonymized, pseudonymized_at,
         loyalty_points_balance, loyalty_tier, created_at, updated_at
  FROM customers
  WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
  LIMIT 1
`;

export const GET_BY_ID_SELECT_CUSTOMER_CONTACTS_SQL = `
  SELECT id, type, value, is_primary
  FROM customer_contacts
  WHERE organization_id = $1 AND customer_id = $2
  ORDER BY is_primary DESC, created_at ASC
`;

export const GET_BY_ID_SELECT_CUSTOMER_ADDRESSES_SQL = `
  SELECT id, label, line1, line2, city, province, district, subdistrict, postal_code, biteship_area_id, country_code, is_primary
  FROM customer_addresses
  WHERE organization_id = $1 AND customer_id = $2
  ORDER BY is_primary DESC, created_at ASC
`;

export const FIND_VERIFIED_PORTAL_USERS_BY_CONTACT_SQL = `
  SELECT id
  FROM users
  WHERE is_active = true
    AND (
      ($1::text IS NOT NULL AND email_verified_at IS NOT NULL AND LOWER(email) = LOWER($1::text))
      OR ($2::text IS NOT NULL AND phone_verified_at IS NOT NULL AND phone_normalized = $2::text)
    )
  LIMIT 2
`;

export const CREATE_INSERT_CUSTOMERS_SQL = `
  INSERT INTO customers (
    id, organization_id, portal_user_id, code, full_name, email, phone, notes,
    is_active, is_pseudonymized, loyalty_points_balance, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $7::uuid, $2, $3, $4, $5, $6,
    true, false, 0, NOW(), NOW()
  )
  RETURNING id, organization_id, code, full_name, email, phone, notes,
            is_active, is_pseudonymized, pseudonymized_at,
            loyalty_points_balance, loyalty_tier, created_at, updated_at
`;

export const UPDATE_SELECT_CUSTOMERS_SQL = `
  SELECT id, is_pseudonymized
  FROM customers
  WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
  FOR UPDATE
`;

export const SOFT_DELETE_UPDATE_CUSTOMERS_SQL = `
  UPDATE customers
  SET deleted_at = NOW(), is_active = false, updated_at = NOW()
  WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
  RETURNING id
`;

export const PSEUDONYMIZE_SELECT_CUSTOMERS_SQL = `
  SELECT id, code, is_pseudonymized
  FROM customers
  WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
  FOR UPDATE
`;

export const PSEUDONYMIZE_UPDATE_CUSTOMERS_SQL = `
  UPDATE customers
  SET full_name = $3,
      email = NULL,
      phone = NULL,
      notes = NULL,
      is_active = false,
      is_pseudonymized = true,
      pseudonymized_at = NOW(),
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
  RETURNING id, organization_id, code, full_name, email, phone, notes,
            is_active, is_pseudonymized, pseudonymized_at,
            loyalty_points_balance, loyalty_tier, created_at, updated_at
`;

export const PSEUDONYMIZE_DELETE_CUSTOMER_CONTACTS_SQL = `DELETE FROM customer_contacts WHERE organization_id = $1 AND customer_id = $2`;

export const PSEUDONYMIZE_DELETE_CUSTOMER_ADDRESSES_SQL = `DELETE FROM customer_addresses WHERE organization_id = $1 AND customer_id = $2`;

export const LIST_PETS_SELECT_CUSTOMERS_SQL = `SELECT id FROM customers WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL LIMIT 1`;

export const LIST_PETS_SELECT_PET_OWNERS_SQL = `
  SELECT p.id AS pet_id, p.name, p.species_id, s.name AS species_name,
         p.breed_id, b.name AS breed_name, p.gender, p.microchip_no,
         po.relationship, po.is_primary, po.valid_from, po.valid_until, p.deceased_at
  FROM pet_owners po
  JOIN pets p ON p.id = po.pet_id AND p.organization_id = po.organization_id
  JOIN species s ON s.id = p.species_id
  LEFT JOIN breeds b ON b.id = p.breed_id
  WHERE po.organization_id = $1 AND po.customer_id = $2 AND p.deleted_at IS NULL
  ORDER BY po.valid_until NULLS FIRST, po.is_primary DESC, p.name ASC
`;

export const REPLACE_CONTACTS_IN_TX_INSERT_CUSTOMER_CONTACTS_SQL = `
  INSERT INTO customer_contacts (
    id, organization_id, customer_id, type, value, is_primary, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, NOW(), NOW())
  RETURNING id, type, value, is_primary
`;

export const REPLACE_ADDRESSES_IN_TX_INSERT_CUSTOMER_ADDRESSES_SQL = `
  INSERT INTO customer_addresses (
    id, organization_id, customer_id, label, line1, line2, city, province,
    district, subdistrict, postal_code, biteship_area_id, country_code, is_primary, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $11, $12, $8, $13, $9, $10, NOW(), NOW())
  RETURNING id, label, line1, line2, city, province, district, subdistrict, postal_code, biteship_area_id, country_code, is_primary
`;

export function buildCountCustomersSql(whereClause: string): string {
  return `SELECT COUNT(*)::int AS total FROM customers c WHERE ${whereClause}`;
}

export function buildListSELECTPetOwnersSql(
  whereClause: string,
  orderClause: string,
  limitParamIdx: number,
  offsetParamIdx?: number,
): string {
  const offsetSql = offsetParamIdx ? ` OFFSET $${offsetParamIdx}` : '';
  return `SELECT c.id, c.organization_id, c.code, c.full_name, c.email, c.phone, c.notes,
                c.is_active, c.is_pseudonymized, c.pseudonymized_at,
                c.loyalty_points_balance, c.loyalty_tier, c.created_at, c.updated_at,
                (SELECT COUNT(*)::text FROM pet_owners po
                 JOIN pets p ON p.id = po.pet_id AND p.organization_id = po.organization_id
                 WHERE po.organization_id = c.organization_id
                   AND po.customer_id = c.id
                   AND po.valid_until IS NULL
                   AND p.deleted_at IS NULL) AS pet_count
         FROM customers c
         WHERE ${whereClause}
         ORDER BY ${orderClause}
         LIMIT $${limitParamIdx}${offsetSql}`;
}

export function buildUpdateUPDATECustomersSql(setClause: string): string {
  return `UPDATE customers
         SET ${setClause}
         WHERE id = $1 AND organization_id = $2
         RETURNING id, organization_id, code, full_name, email, phone, notes,
                   is_active, is_pseudonymized, pseudonymized_at,
                   loyalty_points_balance, loyalty_tier, created_at, updated_at`;
}
