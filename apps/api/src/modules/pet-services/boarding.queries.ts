// =============================================================================
// BOARDING ZONES (Jenjang 1: Zona / Ruang Penitipan)
// =============================================================================

export function buildListBoardingZonesSql(whereClause: string): string {
  return `
    SELECT
      z.id,
      z.organization_id,
      z.branch_id,
      z.code,
      z.name,
      z.description,
      z.max_rooms,
      z.is_active,
      COUNT(DISTINCT r.id)::int AS room_count,
      COUNT(DISTINCT r.id) FILTER (WHERE r.is_active = true)::int AS active_room_count,
      COUNT(DISTINCT r.id) FILTER (WHERE bs.id IS NOT NULL)::int AS occupied_room_count,
      COUNT(DISTINCT r.id) FILTER (WHERE r.is_active = true AND bs.id IS NULL)::int AS available_room_count,
      z.created_at,
      z.updated_at
    FROM boarding_zones z
    LEFT JOIN boarding_facility_rooms r
      ON r.zone_id = z.id
     AND r.organization_id = z.organization_id
     AND r.deleted_at IS NULL
    LEFT JOIN boarding_stays bs
      ON bs.boarding_facility_room_id = r.id
     AND bs.organization_id = r.organization_id
     AND bs.checked_out_at IS NULL
    WHERE ${whereClause}
    GROUP BY z.id
    ORDER BY z.is_active DESC, z.name ASC, z.code ASC
  `;
}

export const CHECK_BOARDING_ZONE_CODE_EXISTS_SQL = `
  SELECT 1 AS ok
  FROM boarding_zones
  WHERE organization_id = $1
    AND branch_id = $2
    AND UPPER(code) = UPPER($3)
    AND ($4::uuid IS NULL OR id <> $4::uuid)
  LIMIT 1
`;

export const CHECK_BOARDING_ZONE_NAME_EXISTS_SQL = `
  SELECT 1 AS ok
  FROM boarding_zones
  WHERE organization_id = $1
    AND branch_id = $2
    AND deleted_at IS NULL
    AND LOWER(TRIM(name)) = LOWER(TRIM($3))
    AND ($4::uuid IS NULL OR id <> $4::uuid)
  LIMIT 1
`;

export const INSERT_BOARDING_ZONE_SQL = `
  INSERT INTO boarding_zones (
    id, organization_id, branch_id, code, name, description,
    max_rooms, is_active, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, $5,
    $6, true, NOW(), NOW()
  )
  RETURNING id, organization_id, branch_id, code, name, description,
            max_rooms, is_active, created_at, updated_at
`;

export const SELECT_BOARDING_ZONE_FOR_UPDATE_SQL = `
  SELECT id, organization_id, branch_id, code, name, description,
         max_rooms, is_active, created_at, updated_at
  FROM boarding_zones
  WHERE id = $1 AND organization_id = $2 AND branch_id = $3 AND deleted_at IS NULL
  FOR UPDATE
`;

export const SELECT_BOARDING_ZONE_USAGE_STATS_SQL = `
  SELECT
    COUNT(DISTINCT r.id) FILTER (WHERE r.deleted_at IS NULL)::int AS room_count,
    COUNT(DISTINCT r.id) FILTER (WHERE r.deleted_at IS NULL AND r.is_active = true)::int AS active_room_count,
    COUNT(DISTINCT r.id) FILTER (WHERE r.deleted_at IS NULL AND bs.id IS NOT NULL)::int AS occupied_room_count,
    COUNT(DISTINCT r.id) FILTER (WHERE r.deleted_at IS NULL AND r.is_active = true AND bs.id IS NULL)::int AS available_room_count,
    COUNT(DISTINCT r.id) FILTER (WHERE r.deleted_at IS NOT NULL)::int AS deleted_room_count
  FROM boarding_facility_rooms r
  LEFT JOIN boarding_stays bs
    ON bs.boarding_facility_room_id = r.id
   AND bs.organization_id = r.organization_id
   AND bs.checked_out_at IS NULL
  WHERE r.organization_id = $1
    AND r.branch_id = $2
    AND r.zone_id = $3
`;

export const UPDATE_BOARDING_ZONE_SQL = `
  UPDATE boarding_zones
  SET code = $1,
      name = $2,
      description = $3,
      max_rooms = $4,
      is_active = $5,
      updated_at = NOW()
  WHERE id = $6 AND organization_id = $7 AND branch_id = $8 AND deleted_at IS NULL
  RETURNING id, organization_id, branch_id, code, name, description,
            max_rooms, is_active, created_at, updated_at
`;

export const SOFT_DELETE_BOARDING_ZONE_SQL = `
  UPDATE boarding_zones
  SET deleted_at = NOW(),
      is_active = false,
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2 AND branch_id = $3 AND deleted_at IS NULL
`;

export const HARD_DELETE_BOARDING_ZONE_SQL = `
  DELETE FROM boarding_zones
  WHERE id = $1 AND organization_id = $2 AND branch_id = $3
`;

// =============================================================================
// BOARDING ROOMS (Jenjang 2: Unit Kamar / Kandang)
// =============================================================================

export function buildListBoardingRoomsWithZoneSql(whereClause: string): string {
  return `
    SELECT
      r.id,
      r.organization_id,
      r.branch_id,
      r.zone_id,
      z.code AS zone_code,
      z.name AS zone_name,
      z.max_rooms AS zone_max_rooms,
      r.code,
      r.name,
      r.room_tier,
      r.daily_rate::text AS daily_rate,
      r.currency_code,
      r.is_active,
      bs.id AS active_stay_id,
      p.name AS active_pet_name,
      r.created_at,
      r.updated_at
    FROM boarding_facility_rooms r
    LEFT JOIN boarding_zones z
      ON z.id = r.zone_id
     AND z.organization_id = r.organization_id
     AND z.deleted_at IS NULL
    LEFT JOIN boarding_stays bs
      ON bs.boarding_facility_room_id = r.id
     AND bs.organization_id = r.organization_id
     AND bs.checked_out_at IS NULL
    LEFT JOIN pets p
      ON p.id = bs.pet_id
     AND p.organization_id = r.organization_id
    WHERE ${whereClause}
    ORDER BY COALESCE(z.name, 'zzzz') ASC, r.code ASC, r.name ASC
  `;
}

export const SELECT_BOARDING_ROOM_WITH_ZONE_BY_ID_SQL = `
  SELECT
    r.id,
    r.organization_id,
    r.branch_id,
    r.zone_id,
    z.code AS zone_code,
    z.name AS zone_name,
    z.max_rooms AS zone_max_rooms,
    r.code,
    r.name,
    r.room_tier,
    r.daily_rate::text AS daily_rate,
    r.currency_code,
    r.is_active,
    bs.id AS active_stay_id,
    p.name AS active_pet_name,
    r.created_at,
    r.updated_at
  FROM boarding_facility_rooms r
  LEFT JOIN boarding_zones z
    ON z.id = r.zone_id
   AND z.organization_id = r.organization_id
   AND z.deleted_at IS NULL
  LEFT JOIN boarding_stays bs
    ON bs.boarding_facility_room_id = r.id
   AND bs.organization_id = r.organization_id
   AND bs.checked_out_at IS NULL
  LEFT JOIN pets p
    ON p.id = bs.pet_id
   AND p.organization_id = r.organization_id
  WHERE r.id = $1 AND r.organization_id = $2 AND r.branch_id = $3 AND r.deleted_at IS NULL
  LIMIT 1
`;

export const CHECK_BOARDING_ROOM_CODE_EXISTS_SQL = `
  SELECT 1 AS ok
  FROM boarding_facility_rooms
  WHERE organization_id = $1
    AND branch_id = $2
    AND UPPER(code) = UPPER($3)
    AND ($4::uuid IS NULL OR id <> $4::uuid)
  LIMIT 1
`;

export const CHECK_BOARDING_ROOM_NAME_EXISTS_SQL = `
  SELECT 1 AS ok
  FROM boarding_facility_rooms
  WHERE organization_id = $1
    AND branch_id = $2
    AND deleted_at IS NULL
    AND zone_id IS NOT DISTINCT FROM $3::uuid
    AND LOWER(TRIM(name)) = LOWER(TRIM($4))
    AND ($5::uuid IS NULL OR id <> $5::uuid)
  LIMIT 1
`;

export const COUNT_ACTIVE_ROOMS_IN_ZONE_SQL = `
  SELECT COUNT(*)::int AS total
  FROM boarding_facility_rooms
  WHERE organization_id = $1
    AND branch_id = $2
    AND zone_id = $3
    AND deleted_at IS NULL
    AND ($4::uuid IS NULL OR id <> $4::uuid)
`;

export const INSERT_BOARDING_ROOM_WITH_ZONE_SQL = `
  INSERT INTO boarding_facility_rooms (
    id, organization_id, branch_id, zone_id, code, name, room_tier,
    daily_rate, currency_code, is_active, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, $5, $6,
    $7::numeric(20,4), $8, true, NOW(), NOW()
  )
  RETURNING id
`;

export const SELECT_BOARDING_ROOM_FOR_UPDATE_SQL = `
  SELECT id, organization_id, branch_id, zone_id, code, name, room_tier,
         daily_rate::text AS daily_rate, currency_code, is_active
  FROM boarding_facility_rooms
  WHERE id = $1 AND organization_id = $2 AND branch_id = $3 AND deleted_at IS NULL
  FOR UPDATE
`;

export const SELECT_BOARDING_ROOM_STAY_STATS_SQL = `
  SELECT
    EXISTS (
      SELECT 1 FROM boarding_stays
      WHERE organization_id = $1
        AND boarding_facility_room_id = $2
        AND checked_out_at IS NULL
    ) AS has_active_stay,
    EXISTS (
      SELECT 1 FROM boarding_stays
      WHERE organization_id = $1
        AND boarding_facility_room_id = $2
    ) AS has_any_stay
`;

export const UPDATE_BOARDING_ROOM_WITH_ZONE_SQL = `
  UPDATE boarding_facility_rooms
  SET code = $1,
      name = $2,
      zone_id = $3,
      room_tier = $4,
      daily_rate = $5::numeric(20,4),
      is_active = $6,
      updated_at = NOW()
  WHERE id = $7 AND organization_id = $8 AND branch_id = $9 AND deleted_at IS NULL
`;

export const SOFT_DELETE_BOARDING_ROOM_SQL = `
  UPDATE boarding_facility_rooms
  SET deleted_at = NOW(),
      is_active = false,
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2 AND branch_id = $3 AND deleted_at IS NULL
`;

export const HARD_DELETE_BOARDING_ROOM_SQL = `
  DELETE FROM boarding_facility_rooms
  WHERE id = $1 AND organization_id = $2 AND branch_id = $3
`;

// =============================================================================
// BOARDING RESERVATIONS & VALIDATION
// =============================================================================

export const LOCK_BOARDING_PET_SQL = `
  SELECT pg_advisory_xact_lock(hashtext('boarding-pet:' || $1 || ':' || $2))
`;

export const CHECK_BOARDING_RESERVATION_PET_OVERLAP_SQL = `
  SELECT id
  FROM boarding_reservations
  WHERE organization_id = $1
    AND pet_id = $2
    AND ($3::uuid IS NULL OR id <> $3::uuid)
    AND status IN (
      'BOOKED'::"BoardingReservationStatus",
      'CONFIRMED'::"BoardingReservationStatus",
      'CHECKED_IN'::"BoardingReservationStatus"
    )
    AND planned_check_in < $5::timestamptz
    AND planned_check_out > $4::timestamptz
  LIMIT 1
`;

export const CHECK_BOARDING_ACTIVE_STAY_PET_OVERLAP_SQL = `
  SELECT bs.id
  FROM boarding_stays bs
  JOIN boarding_reservations br
    ON br.id = bs.reservation_id
   AND br.organization_id = bs.organization_id
  WHERE bs.organization_id = $1
    AND bs.pet_id = $2
    AND bs.checked_out_at IS NULL
    AND ($3::uuid IS NULL OR bs.reservation_id <> $3::uuid)
    AND bs.checked_in_at < $5::timestamptz
    AND GREATEST(NOW(), br.planned_check_out) > $4::timestamptz
  LIMIT 1
`;

export const CHECK_PET_HAS_ACTIVE_BOARDING_STAY_SQL = `
  SELECT id
  FROM boarding_stays
  WHERE organization_id = $1
    AND pet_id = $2
    AND checked_out_at IS NULL
  LIMIT 1
`;

export const SELECT_BOARDING_CALENDAR_CANCEL_CONTEXT_SQL = `
  SELECT br.id, br.planned_check_in, br.planned_check_out, br.version,
         p.name AS pet_name,
         b.name AS branch_name, b.address AS branch_address, b.city_code AS branch_city,
         o.name AS organization_name,
         c.full_name AS customer_name, c.email AS customer_email,
         c.portal_user_id AS customer_portal_user_id
  FROM boarding_reservations br
  JOIN pets p ON p.id = br.pet_id AND p.organization_id = br.organization_id
  JOIN customers c ON c.id = br.customer_id AND c.organization_id = br.organization_id
  JOIN branches b ON b.id = br.branch_id AND b.organization_id = br.organization_id
  JOIN organizations o ON o.id = br.organization_id
  WHERE br.organization_id = $1 AND br.id = $2
  LIMIT 1
`;

export const SELECT_BOARDING_RESERVATION_BY_ID_SQL = `
  SELECT br.id, br.organization_id, br.branch_id, br.customer_id, c.full_name AS customer_name,
         br.pet_id, p.name AS pet_name, br.status::text AS status,
         br.planned_check_in, br.planned_check_out, br.feeding_instructions,
         br.medication_instructions, br.special_notes, br.version, br.created_at, br.updated_at
  FROM boarding_reservations br
  JOIN customers c ON c.id = br.customer_id AND c.organization_id = br.organization_id
  JOIN pets p ON p.id = br.pet_id AND p.organization_id = br.organization_id
  WHERE br.id = $1 AND br.organization_id = $2 AND br.branch_id = $3
  LIMIT 1
`;

export const SELECT_BOARDING_RESERVATION_FOR_UPDATE_SQL = `
  SELECT id, customer_id, pet_id, status::text AS status,
         planned_check_in, planned_check_out, feeding_instructions,
         medication_instructions, special_notes, version
  FROM boarding_reservations
  WHERE id = $1 AND organization_id = $2 AND branch_id = $3
  FOR UPDATE
`;

export const UPDATE_BOARDING_RESERVATION_FULL_SQL = `
  UPDATE boarding_reservations
  SET customer_id = $1,
      pet_id = $2,
      status = $3::"BoardingReservationStatus",
      planned_check_in = $4::timestamptz,
      planned_check_out = $5::timestamptz,
      feeding_instructions = $6,
      medication_instructions = $7,
      special_notes = $8,
      version = version + 1,
      updated_at = NOW()
  WHERE id = $9 AND organization_id = $10 AND branch_id = $11
`;

export const CHECK_RESERVATION_HAS_STAYS_SQL = `
  SELECT EXISTS (
    SELECT 1 FROM boarding_stays
    WHERE organization_id = $1 AND reservation_id = $2
  ) AS has_stay
`;

export const DELETE_BOARDING_DEPOSIT_META_SQL = `
  DELETE FROM external_references
  WHERE organization_id = $1
    AND provider = 'INTERNAL_BOARDING'
    AND entity_type = 'BOARDING_DEPOSIT'
    AND entity_id = $2
`;

export const DELETE_BOARDING_RESERVATION_SQL = `
  DELETE FROM boarding_reservations
  WHERE id = $1 AND organization_id = $2 AND branch_id = $3
`;

// =============================================================================
// BOARDING STAYS & ENHANCED CHECK-OUT + AUTO-INVOICE
// =============================================================================

export const SELECT_BOARDING_ROOM_FOR_CHECKIN_SQL = `
  SELECT
    r.id,
    r.code,
    r.name,
    r.room_tier,
    r.daily_rate::text AS daily_rate,
    r.currency_code,
    r.zone_id,
    z.name AS zone_name
  FROM boarding_facility_rooms r
  LEFT JOIN boarding_zones z
    ON z.id = r.zone_id
   AND z.organization_id = r.organization_id
   AND z.deleted_at IS NULL
  WHERE r.id = $1
    AND r.organization_id = $2
    AND r.branch_id = $3
    AND r.is_active = true
    AND r.deleted_at IS NULL
    AND (r.zone_id IS NULL OR (z.id IS NOT NULL AND z.is_active = true))
  LIMIT 1
  FOR SHARE OF r
`;

export const SELECT_BOARDING_ZONE_FOR_CHECKIN_SHARE_SQL = `
  SELECT id, is_active, deleted_at
  FROM boarding_zones
  WHERE organization_id = $1
    AND id = $2
  FOR SHARE
`;

export const INSERT_BOARDING_STAY_ON_CHECKIN_SQL = `
  INSERT INTO boarding_stays (
    id, organization_id, branch_id, reservation_id, pet_id,
    boarding_facility_room_id, checked_in_at, check_in_assessment,
    created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, NOW(), $6, NOW(), NOW())
  RETURNING id, organization_id, branch_id, reservation_id, pet_id,
            boarding_facility_room_id, checked_in_at, checked_out_at,
            check_in_assessment, check_out_notes, invoice_id, created_at, updated_at
`;

export function buildListBoardingStaysEnrichedSql(whereClause: string): string {
  return `
    SELECT
      bs.id,
      bs.organization_id,
      bs.branch_id,
      bs.reservation_id,
      br.customer_id,
      c.full_name AS customer_name,
      bs.pet_id,
      p.name AS pet_name,
      bs.boarding_facility_room_id,
      r.code AS room_code,
      r.name AS room_name,
      r.room_tier,
      r.daily_rate::text AS daily_rate,
      r.currency_code,
      r.zone_id,
      z.name AS zone_name,
      bs.checked_in_at,
      bs.checked_out_at,
      bs.check_in_assessment,
      bs.check_out_notes,
      bs.invoice_id,
      inv.invoice_number,
      (
        SELECT COUNT(*)::int
        FROM boarding_daily_logs bdl
        WHERE bdl.organization_id = bs.organization_id
          AND bdl.boarding_stay_id = bs.id
      ) AS daily_logs_count,
      bs.created_at,
      bs.updated_at
    FROM boarding_stays bs
    JOIN boarding_reservations br
      ON br.id = bs.reservation_id AND br.organization_id = bs.organization_id
    JOIN customers c
      ON c.id = br.customer_id AND c.organization_id = bs.organization_id
    JOIN pets p
      ON p.id = bs.pet_id AND p.organization_id = bs.organization_id
    JOIN boarding_facility_rooms r
      ON r.id = bs.boarding_facility_room_id AND r.organization_id = bs.organization_id
    LEFT JOIN boarding_zones z
      ON z.id = r.zone_id AND z.organization_id = r.organization_id
    LEFT JOIN invoices inv
      ON inv.id = bs.invoice_id AND inv.organization_id = bs.organization_id
    WHERE ${whereClause}
    ORDER BY bs.checked_in_at DESC
    LIMIT 200
  `;
}

export const SELECT_BOARDING_STAY_FOR_CHECKOUT_SQL = `
  SELECT
    bs.id,
    bs.reservation_id,
    br.customer_id,
    bs.pet_id,
    p.name AS pet_name,
    bs.boarding_facility_room_id,
    r.code AS room_code,
    r.name AS room_name,
    r.room_tier,
    r.daily_rate::text AS daily_rate,
    r.currency_code,
    r.zone_id,
    z.name AS zone_name,
    bs.checked_in_at,
    bs.checked_out_at,
    bs.invoice_id
  FROM boarding_stays bs
  JOIN boarding_reservations br
    ON br.id = bs.reservation_id AND br.organization_id = bs.organization_id
  JOIN pets p
    ON p.id = bs.pet_id AND p.organization_id = bs.organization_id
  JOIN boarding_facility_rooms r
    ON r.id = bs.boarding_facility_room_id AND r.organization_id = bs.organization_id
  LEFT JOIN boarding_zones z
    ON z.id = r.zone_id AND z.organization_id = r.organization_id
  WHERE bs.id = $1 AND bs.organization_id = $2 AND bs.branch_id = $3
  FOR UPDATE OF bs
`;

export const COMPLETE_BOARDING_STAY_CHECKOUT_SQL = `
  UPDATE boarding_stays
  SET checked_out_at = GREATEST(checked_in_at, NOW()),
      check_out_notes = $3,
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
  RETURNING id, organization_id, branch_id, reservation_id, pet_id,
            boarding_facility_room_id, checked_in_at, checked_out_at,
            check_in_assessment, check_out_notes, invoice_id, created_at, updated_at
`;

export const INSERT_BOARDING_CHECKOUT_INVOICE_SQL = `
  INSERT INTO invoices (
    id, organization_id, branch_id, customer_id, invoice_number, currency_code,
    exchange_rate, subtotal, tax_total, discount_total, grand_total,
    amount_paid, amount_credited, status, issued_at, issued_by_user_id,
    version, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, $5,
    1, $6::numeric(20,4), 0, 0, $6::numeric(20,4),
    $7::numeric(20,4), 0, $8::"InvoiceStatus", NOW(), $9,
    1, NOW(), NOW()
  )
  RETURNING id, invoice_number
`;

export const INSERT_BOARDING_CHECKOUT_INVOICE_LINE_SQL = `
  INSERT INTO invoice_lines (
    id, organization_id, invoice_id, description, quantity, unit_price,
    discount_amount, tax_amount, line_total, source_type, source_id,
    is_active_claim, created_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4::numeric(20,6), $5::numeric(20,4),
    0, 0, $6::numeric(20,4), 'BOARDING', $7, true, NOW()
  )
`;

export const INSERT_BOARDING_DEPOSIT_PAYMENT_SQL = `
  INSERT INTO payments (
    id, organization_id, branch_id, cash_session_id, payment_method, qris_mode,
    provider, provider_ref, currency_code, exchange_rate, amount, status,
    received_by_user_id, succeeded_at, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, NULL, $3::"PaymentMethod", $4::"QrisMode",
    'MANUAL', $5, $6, 1, $7::numeric(20,4), 'SUCCEEDED'::"PaymentStatus",
    $8, COALESCE($9::timestamptz, NOW()), NOW(), NOW()
  )
  RETURNING id
`;

export const INSERT_BOARDING_DEPOSIT_PAYMENT_ALLOCATION_SQL = `
  INSERT INTO payment_allocations (
    id, organization_id, payment_id, invoice_id, amount, created_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4::numeric(20,4), NOW()
  )
`;

export const SELECT_OPEN_CASH_SESSION_FOR_BOARDING_SQL = `
  SELECT id
  FROM cash_sessions
  WHERE organization_id = $1
    AND branch_id = $2
    AND status = 'OPEN'
  LIMIT 1
  FOR SHARE
`;

export const INSERT_BOARDING_SETTLEMENT_PAYMENT_SQL = `
  INSERT INTO payments (
    id, organization_id, branch_id, cash_session_id, payment_method, qris_mode,
    provider, provider_ref, currency_code, exchange_rate, amount, status,
    received_by_user_id, succeeded_at, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3::uuid, $4::"PaymentMethod", $5::"QrisMode",
    'MANUAL', $6, $7, 1, $8::numeric(20,4), 'SUCCEEDED'::"PaymentStatus",
    $9, NOW(), NOW(), NOW()
  )
  RETURNING id
`;

export const INSERT_BOARDING_CASH_MOVEMENT_SQL = `
  INSERT INTO cash_movements (
    id, organization_id, cash_session_id, movement_type, amount_delta,
    reference_type, reference_id, notes, actor_user_id, occurred_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, 'SALE_PAYMENT'::"CashMovementType", $3::numeric(20,4),
    'PAYMENT', $4::uuid, $5, $6::uuid, NOW()
  )
`;

export const LINK_BOARDING_STAY_INVOICE_SQL = `
  UPDATE boarding_stays
  SET invoice_id = $3,
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const SELECT_BOARDING_BRANCH_OR_ORG_CURRENCY_SQL = `
  SELECT COALESCE(b.currency_code, o.currency_code, 'IDR') AS currency_code
  FROM organizations o
  LEFT JOIN branches b
    ON b.id = $2 AND b.organization_id = o.id AND b.deleted_at IS NULL
  WHERE o.id = $1 AND o.deleted_at IS NULL
  LIMIT 1
`;
