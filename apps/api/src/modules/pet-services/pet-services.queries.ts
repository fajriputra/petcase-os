export const CREATE_GROOMING_BOOKING_SELECT_CUSTOMERS_SQL = `SELECT id FROM customers WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL`;

export const CREATE_GROOMING_BOOKING_SELECT_PETS_SQL = `SELECT id FROM pets WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL`;

export const VERIFY_GROOMING_PET_OWNERSHIP_SQL = `
  SELECT 1 AS ok
  FROM pet_owners po
  JOIN pets p ON p.id = po.pet_id AND p.organization_id = po.organization_id
  WHERE po.organization_id = $1
    AND po.customer_id = $2
    AND po.pet_id = $3
    AND po.valid_until IS NULL
    AND p.deleted_at IS NULL
  LIMIT 1
`;

export const CREATE_GROOMING_BOOKING_SELECT_SERVICES_SQL = `
  SELECT id, category, is_active
  FROM services
  WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
  LIMIT 1
`;

export const CREATE_GROOMING_BOOKING_SELECT_RESOURCES_SQL = `
  SELECT id
  FROM resources
  WHERE id = $1 AND organization_id = $2 AND branch_id = $3 AND is_active = true AND deleted_at IS NULL
`;

export const VERIFY_GROOMING_STAFF_MEMBER_SQL = `
  SELECT m.user_id AS id
  FROM memberships m
  JOIN users u ON u.id = m.user_id
  WHERE m.organization_id = $1
    AND m.user_id = $2
    AND m.status = 'ACTIVE'
    AND u.is_active = true
    AND (
      m.branch_scope_mode = 'ALL_BRANCHES'
      OR EXISTS (
        SELECT 1 FROM membership_branches mb
        WHERE mb.organization_id = m.organization_id
          AND mb.membership_id = m.id
          AND mb.branch_id = $3
      )
    )
  LIMIT 1
`;

export const LIST_GROOMING_STAFF_OPTIONS_SQL = `
  SELECT m.user_id, u.full_name, u.email
  FROM memberships m
  JOIN users u ON u.id = m.user_id
  WHERE m.organization_id = $1
    AND m.status = 'ACTIVE'
    AND u.is_active = true
    AND (
      m.branch_scope_mode = 'ALL_BRANCHES'
      OR EXISTS (
        SELECT 1 FROM membership_branches mb
        WHERE mb.organization_id = m.organization_id
          AND mb.membership_id = m.id
          AND mb.branch_id = $2
      )
    )
  ORDER BY u.full_name ASC
`;

export const LOCK_GROOMING_BOOKING_BRANCH_SQL = `SELECT pg_advisory_xact_lock(hashtext('grooming-slot:' || $1 || ':' || $2))`;

export const CHECK_GROOMING_PET_OVERLAP_SQL = `
  SELECT id
  FROM grooming_bookings
  WHERE organization_id = $1
    AND pet_id = $2
    AND ($3::uuid IS NULL OR id <> $3::uuid)
    AND status NOT IN ('COMPLETED'::"GroomingStatus", 'CANCELLED'::"GroomingStatus", 'NO_SHOW'::"GroomingStatus")
    AND scheduled_starts_at < $5::timestamptz
    AND scheduled_ends_at > $4::timestamptz
  LIMIT 1
`;

export const CHECK_GROOMING_BOOKING_OVERLAP_SQL = `
  SELECT id,
         ($3::uuid IS NOT NULL AND station_resource_id = $3::uuid) AS station_conflict,
         ($4::uuid IS NOT NULL AND groomer_user_id = $4::uuid) AS groomer_conflict
  FROM grooming_bookings
  WHERE organization_id = $1
    AND branch_id = $2
    AND ($7::uuid IS NULL OR id <> $7::uuid)
    AND status NOT IN ('COMPLETED'::"GroomingStatus", 'CANCELLED'::"GroomingStatus", 'NO_SHOW'::"GroomingStatus")
    AND scheduled_starts_at < $6::timestamptz
    AND scheduled_ends_at > $5::timestamptz
    AND (
      ($3::uuid IS NOT NULL AND station_resource_id = $3::uuid)
      OR ($4::uuid IS NOT NULL AND groomer_user_id = $4::uuid)
    )
  LIMIT 1
`;

export const SELECT_BRANCH_GROOMING_POLICY_SQL = `
  SELECT COALESCE(b.timezone, o.timezone, 'Asia/Jakarta') AS timezone,
         b.is_24_hours,
         b.max_daily_grooming_bookings
  FROM branches b
  JOIN organizations o ON o.id = b.organization_id
  WHERE b.id = $1 AND b.organization_id = $2 AND b.deleted_at IS NULL
  LIMIT 1
`;

export const SELECT_BRANCH_HOLIDAY_FOR_DATE_SQL = `
  SELECT name, is_closed, open_time, close_time
  FROM branch_holidays
  WHERE organization_id = $1 AND branch_id = $2 AND holiday_date = $3::date
  LIMIT 1
`;

export const SELECT_BRANCH_OPERATING_HOUR_FOR_DAY_SQL = `
  SELECT is_closed, open_time, close_time
  FROM branch_operating_hours
  WHERE organization_id = $1 AND branch_id = $2 AND day_of_week = $3
  LIMIT 1
`;

export const COUNT_BRANCH_DAILY_GROOMING_BOOKINGS_SQL = `
  SELECT COUNT(*)::int AS total
  FROM grooming_bookings
  WHERE organization_id = $1
    AND branch_id = $2
    AND ($3::uuid IS NULL OR id <> $3::uuid)
    AND status NOT IN ('CANCELLED'::"GroomingStatus", 'NO_SHOW'::"GroomingStatus")
    AND (scheduled_starts_at AT TIME ZONE $4)::date = $5::date
`;

export const SELECT_ORG_CURRENCY_FOR_PACKAGES_SQL = `
  SELECT COALESCE(currency_code, 'IDR') AS currency_code
  FROM organizations
  WHERE id = $1 AND deleted_at IS NULL
  LIMIT 1
`;

export const INSERT_DEFAULT_GROOMING_PACKAGE_SQL = `
  INSERT INTO services (
    id, organization_id, code, name, category,
    duration_minutes, default_price, currency_code, is_active, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, 'GROOMING',
    $4, $5::numeric(20,4), $6, true, NOW(), NOW()
  )
  ON CONFLICT (organization_id, code) DO NOTHING
  RETURNING id
`;

export const LIST_ACTIVE_GROOMING_PACKAGES_SQL = `
  SELECT id, code, name, category, duration_minutes,
         default_price::text AS default_price, currency_code, is_active
  FROM services
  WHERE organization_id = $1
    AND category = 'GROOMING'
    AND is_active = true
    AND deleted_at IS NULL
  ORDER BY name ASC
`;

export const CREATE_GROOMING_BOOKING_INSERT_GROOMING_BOOKINGS_SQL = `
  INSERT INTO grooming_bookings (
    id, organization_id, branch_id, customer_id, pet_id, service_id,
    station_resource_id, groomer_user_id, status,
    scheduled_starts_at, scheduled_ends_at, intake_condition_note,
    version, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, $5,
    $6, $7, 'BOOKED'::"GroomingStatus",
    $8::timestamptz, $9::timestamptz, $10,
    1, NOW(), NOW()
  )
  RETURNING id
`;

export const GET_GROOMING_BOOKING_IN_TX_SELECT_GROOMING_BOOKINGS_SQL = `
  SELECT gb.id, gb.organization_id, gb.branch_id, gb.customer_id, c.full_name AS customer_name,
         gb.pet_id, p.name AS pet_name, gb.service_id, s.name AS service_name,
         s.duration_minutes AS service_duration_minutes, s.default_price::text AS service_default_price,
         gb.station_resource_id, r.name AS station_name,
         gb.groomer_user_id, g.full_name AS groomer_name,
         gb.status::text AS status,
         gb.scheduled_starts_at, gb.scheduled_ends_at, gb.intake_condition_note,
         gb.completion_notes,
         COALESCE(gb.deposit_paid_amount, 0)::numeric(20,4)::text AS deposit_paid_amount,
         inv.id AS invoice_id, inv.invoice_number, inv.status::text AS invoice_status,
         gb.version, gb.created_at, gb.updated_at
  FROM grooming_bookings gb
  JOIN customers c ON c.id = gb.customer_id AND c.organization_id = gb.organization_id
  JOIN pets p ON p.id = gb.pet_id AND p.organization_id = gb.organization_id
  JOIN services s ON s.id = gb.service_id AND s.organization_id = gb.organization_id
  LEFT JOIN resources r ON r.id = gb.station_resource_id AND r.organization_id = gb.organization_id
  LEFT JOIN users g ON g.id = gb.groomer_user_id
  LEFT JOIN invoices inv
    ON inv.id = gb.invoice_id
   AND inv.organization_id = gb.organization_id
   AND inv.status <> 'VOIDED'::"InvoiceStatus"
  WHERE gb.id = $1 AND gb.organization_id = $2 AND gb.branch_id = $3
`;

export const GET_GROOMING_BOOKING_IN_TX_SELECT_GROOMING_CHECKLISTS_SQL = `
  SELECT id, grooming_booking_id, phase, items_json, notes,
         photo_file_asset_id, photo_caption, created_at
  FROM grooming_checklists
  WHERE grooming_booking_id = $1 AND organization_id = $2
  ORDER BY created_at ASC
`;

export const LIST_GROOMING_CHECKLISTS_BY_BOOKING_IDS_SQL = `
  SELECT id, grooming_booking_id, phase, items_json, notes,
         photo_file_asset_id, photo_caption, created_at
  FROM grooming_checklists
  WHERE organization_id = $1
    AND grooming_booking_id = ANY($2::uuid[])
  ORDER BY created_at ASC
`;

export const SELECT_GROOMING_BOOKING_FOR_UPDATE_SQL = `
  SELECT gb.id, gb.customer_id, gb.pet_id, p.name AS pet_name, gb.service_id,
         gb.station_resource_id, gb.groomer_user_id, gb.status::text AS status,
         gb.scheduled_starts_at, gb.scheduled_ends_at,
         gb.intake_condition_note, gb.completion_notes,
         COALESCE(gb.deposit_paid_amount, 0)::numeric(20,4)::text AS deposit_paid_amount,
         gb.invoice_id,
         gb.version
  FROM grooming_bookings gb
  JOIN pets p ON p.id = gb.pet_id AND p.organization_id = gb.organization_id
  WHERE gb.id = $1 AND gb.organization_id = $2 AND gb.branch_id = $3
  FOR UPDATE OF gb
`;

export const CHECK_GROOMING_BOOKING_DELETE_GUARDS_SQL = `
  SELECT
    EXISTS (
      SELECT 1
      FROM public_booking_requests pbr
      WHERE pbr.organization_id = $1
        AND pbr.converted_grooming_booking_id = $2
    ) AS has_public_booking_link,
    (
      EXISTS (
        SELECT 1
        FROM invoice_lines il
        JOIN invoices i
          ON i.id = il.invoice_id AND i.organization_id = il.organization_id
        WHERE il.organization_id = $1
          AND il.source_type = 'GROOMING'
          AND il.source_id = $2
          AND il.is_active_claim = true
          AND i.status <> 'VOIDED'::"InvoiceStatus"
      )
      OR EXISTS (
        SELECT 1
        FROM grooming_bookings gb
        JOIN invoices i
          ON i.id = gb.invoice_id AND i.organization_id = gb.organization_id
        WHERE gb.organization_id = $1
          AND gb.id = $2
          AND i.status <> 'VOIDED'::"InvoiceStatus"
      )
    ) AS has_active_invoice_line
`;

export const UPDATE_GROOMING_BOOKING_SQL = `
  UPDATE grooming_bookings
  SET service_id = $1,
      station_resource_id = $2,
      groomer_user_id = $3,
      scheduled_starts_at = $4::timestamptz,
      scheduled_ends_at = $5::timestamptz,
      intake_condition_note = $6,
      completion_notes = $7,
      version = version + 1,
      updated_at = NOW()
  WHERE id = $8 AND organization_id = $9 AND branch_id = $10
`;

export const SELECT_GROOMING_CALENDAR_CANCEL_CONTEXT_SQL = `
  SELECT gb.id, gb.scheduled_starts_at, gb.scheduled_ends_at, gb.version,
         p.name AS pet_name, s.name AS service_name,
         b.name AS branch_name, b.address AS branch_address, b.city_code AS branch_city,
         o.name AS organization_name,
         c.full_name AS customer_name, c.email AS customer_email,
         c.portal_user_id AS customer_portal_user_id,
         g.id AS groomer_user_id, g.email AS groomer_email, g.full_name AS groomer_name
  FROM grooming_bookings gb
  JOIN pets p ON p.id = gb.pet_id AND p.organization_id = gb.organization_id
  JOIN services s ON s.id = gb.service_id AND s.organization_id = gb.organization_id
  JOIN customers c ON c.id = gb.customer_id AND c.organization_id = gb.organization_id
  JOIN branches b ON b.id = gb.branch_id AND b.organization_id = gb.organization_id
  JOIN organizations o ON o.id = gb.organization_id
  LEFT JOIN users g ON g.id = gb.groomer_user_id AND g.is_active = true
  WHERE gb.organization_id = $1 AND gb.id = $2
  LIMIT 1
`;

export const DELETE_GROOMING_CHECKLISTS_BY_BOOKING_SQL = `
  DELETE FROM grooming_checklists
  WHERE grooming_booking_id = $1 AND organization_id = $2
`;

export const DELETE_GROOMING_BOOKING_SQL = `
  DELETE FROM grooming_bookings
  WHERE id = $1 AND organization_id = $2 AND branch_id = $3
`;

export const TRANSITION_GROOMING_STATUS_SELECT_GROOMING_BOOKINGS_SQL = `
  SELECT status::text AS status, version, pet_id
  FROM grooming_bookings
  WHERE id = $1 AND organization_id = $2 AND branch_id = $3
  FOR UPDATE
`;

export const TRANSITION_GROOMING_STATUS_UPDATE_GROOMING_BOOKINGS_SQL = `
  UPDATE grooming_bookings
  SET status = $1::"GroomingStatus",
      intake_condition_note = COALESCE($2, intake_condition_note),
      completion_notes = COALESCE($3, completion_notes),
      version = version + 1,
      updated_at = NOW()
  WHERE id = $4 AND organization_id = $5
`;

export const MARK_GROOMING_PHOTO_SHARED_SQL = `
  UPDATE file_assets
  SET owner_resource_type = 'GROOMING',
      owner_resource_id = $2,
      is_shared_with_customer = true,
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $3 AND deleted_at IS NULL
`;

export const ADD_GROOMING_CHECKLIST_SELECT_GROOMING_BOOKINGS_SQL = `
  SELECT id, pet_id, status::text AS status
  FROM grooming_bookings
  WHERE id = $1 AND organization_id = $2 AND branch_id = $3
  FOR UPDATE
`;

export const ADD_GROOMING_CHECKLIST_INSERT_GROOMING_CHECKLISTS_SQL = `
  INSERT INTO grooming_checklists (
    id, organization_id, grooming_booking_id, phase, items_json, notes,
    photo_file_asset_id, photo_caption, created_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4::jsonb, $5, $6, $7, NOW())
  RETURNING id, grooming_booking_id, phase, items_json, notes,
            photo_file_asset_id, photo_caption, created_at
`;

export const LIST_BOARDING_ROOMS_SELECT_BOARDING_FACILITY_ROOMS_SQL = `
  SELECT r.id, r.organization_id, r.branch_id, r.code, r.name, r.room_tier,
         r.daily_rate::text AS daily_rate, r.currency_code, r.is_active,
         bs.id AS active_stay_id, p.name AS active_pet_name,
         r.created_at, r.updated_at
  FROM boarding_facility_rooms r
  LEFT JOIN boarding_stays bs
    ON bs.boarding_facility_room_id = r.id
   AND bs.organization_id = r.organization_id
   AND bs.checked_out_at IS NULL
  LEFT JOIN pets p ON p.id = bs.pet_id AND p.organization_id = r.organization_id
  WHERE r.organization_id = $1 AND r.branch_id = $2 AND r.deleted_at IS NULL
  ORDER BY r.code ASC
`;

export function buildListBoardingRoomsSql(whereClause: string): string {
  return `
    SELECT r.id, r.organization_id, r.branch_id, r.code, r.name, r.room_tier,
           r.daily_rate::text AS daily_rate, r.currency_code, r.is_active,
           bs.id AS active_stay_id, p.name AS active_pet_name,
           r.created_at, r.updated_at
    FROM boarding_facility_rooms r
    LEFT JOIN boarding_stays bs
      ON bs.boarding_facility_room_id = r.id
     AND bs.organization_id = r.organization_id
     AND bs.checked_out_at IS NULL
    LEFT JOIN pets p ON p.id = bs.pet_id AND p.organization_id = r.organization_id
    WHERE ${whereClause}
    ORDER BY r.code ASC
  `;
}

export const LIST_BOARDING_ROOM_TIERS_SQL = `
  SELECT id, organization_id, branch_id, code, name, description,
         default_daily_rate::text AS default_daily_rate, sort_order, is_active, created_at
  FROM boarding_room_tiers
  WHERE organization_id = $1::uuid AND is_active = true
  ORDER BY sort_order ASC, name ASC
`;

export const INSERT_BOARDING_ROOM_TIER_SQL = `
  INSERT INTO boarding_room_tiers (
    id, organization_id, branch_id, code, name, description,
    default_daily_rate, sort_order, is_active, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1::uuid, $2::uuid, $3, $4, $5,
    $6::numeric, 50, true, NOW(), NOW()
  )
  RETURNING id, organization_id, branch_id, code, name, description,
            default_daily_rate::text AS default_daily_rate, sort_order, is_active, created_at
`;

export const DELETE_BOARDING_ROOM_TIER_SQL = `
  DELETE FROM boarding_room_tiers
  WHERE id = $1::uuid AND organization_id = $2::uuid AND branch_id = $3::uuid
  RETURNING id
`;

export const CREATE_BOARDING_ROOM_INSERT_BOARDING_FACILITY_ROOMS_SQL = `
  INSERT INTO boarding_facility_rooms (
    id, organization_id, branch_id, code, name, room_tier,
    daily_rate, currency_code, is_active, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, $5,
    $6::numeric(20,4), $7, true, NOW(), NOW()
  )
  RETURNING id, organization_id, branch_id, code, name, room_tier,
            daily_rate::text AS daily_rate, currency_code, is_active, created_at, updated_at
`;

export const UPDATE_BOARDING_ROOM_UPDATE_BOARDING_FACILITY_ROOMS_SQL = `
  UPDATE boarding_facility_rooms
  SET name = COALESCE($1, name),
      room_tier = COALESCE($2, room_tier),
      daily_rate = COALESCE($3::numeric(20,4), daily_rate),
      is_active = COALESCE($4, is_active),
      updated_at = NOW()
  WHERE id = $5 AND organization_id = $6 AND branch_id = $7 AND deleted_at IS NULL
  RETURNING id, organization_id, branch_id, code, name, room_tier,
            daily_rate::text AS daily_rate, currency_code, is_active, created_at, updated_at
`;

export const CREATE_BOARDING_RESERVATION_INSERT_BOARDING_RESERVATIONS_SQL = `
  INSERT INTO boarding_reservations (
    id, organization_id, branch_id, customer_id, pet_id, status,
    planned_check_in, planned_check_out, feeding_instructions,
    medication_instructions, special_notes, version, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, 'BOOKED'::"BoardingReservationStatus",
    $5::timestamptz, $6::timestamptz, $7, $8, $9, 1, NOW(), NOW()
  )
  RETURNING id, organization_id, branch_id, customer_id, pet_id, status::text AS status,
            planned_check_in, planned_check_out, feeding_instructions,
            medication_instructions, special_notes, version, created_at, updated_at
`;

export const UPDATE_BOARDING_RESERVATION_SELECT_BOARDING_RESERVATIONS_SQL = `
  SELECT status::text AS status, version
  FROM boarding_reservations
  WHERE id = $1 AND organization_id = $2 AND branch_id = $3
  FOR UPDATE
`;

export const UPDATE_BOARDING_RESERVATION_UPDATE_BOARDING_RESERVATIONS_SQL = `
  UPDATE boarding_reservations
  SET status = COALESCE($1::"BoardingReservationStatus", status),
      planned_check_in = COALESCE($2::timestamptz, planned_check_in),
      planned_check_out = COALESCE($3::timestamptz, planned_check_out),
      feeding_instructions = COALESCE($4, feeding_instructions),
      medication_instructions = COALESCE($5, medication_instructions),
      special_notes = COALESCE($6, special_notes),
      version = version + 1,
      updated_at = NOW()
  WHERE id = $7 AND organization_id = $8
  RETURNING id, organization_id, branch_id, customer_id, pet_id, status::text AS status,
            planned_check_in, planned_check_out, feeding_instructions,
            medication_instructions, special_notes, version, created_at, updated_at
`;

export const CHECK_IN_BOARDING_RESERVATION_SELECT_BOARDING_RESERVATIONS_SQL = `
  SELECT status::text AS status, version, pet_id
  FROM boarding_reservations
  WHERE id = $1 AND organization_id = $2 AND branch_id = $3
  FOR UPDATE
`;

export const CHECK_IN_BOARDING_RESERVATION_SELECT_BOARDING_FACILITY_ROOMS_SQL = `
  SELECT id, code, name
  FROM boarding_facility_rooms
  WHERE id = $1 AND organization_id = $2 AND branch_id = $3
    AND is_active = true AND deleted_at IS NULL
`;

export const CHECK_IN_BOARDING_RESERVATION_INSERT_BOARDING_STAYS_SQL = `
  INSERT INTO boarding_stays (
    id, organization_id, branch_id, reservation_id, pet_id,
    boarding_facility_room_id, checked_in_at, check_in_assessment,
    created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, NOW(), $6, NOW(), NOW())
  RETURNING id, organization_id, branch_id, reservation_id, pet_id,
            boarding_facility_room_id, checked_in_at, checked_out_at,
            check_in_assessment, created_at, updated_at
`;

export const CHECK_IN_BOARDING_RESERVATION_UPDATE_BOARDING_RESERVATIONS_SQL = `
  UPDATE boarding_reservations
  SET status = 'CHECKED_IN'::"BoardingReservationStatus",
      version = version + 1,
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const LIST_BOARDING_STAYS_SELECT_BOARDING_DAILY_LOGS_SQL = `
  SELECT id, boarding_stay_id, log_date, appetite_notes, activity_notes,
         medication_given_notes, is_shared_with_customer, recorded_by_user_id, created_at
  FROM boarding_daily_logs
  WHERE organization_id = $1 AND boarding_stay_id = ANY($2::uuid[])
  ORDER BY log_date DESC, created_at DESC
`;

export const ADD_BOARDING_DAILY_LOG_SELECT_BOARDING_STAYS_SQL = `SELECT id, pet_id, checked_out_at FROM boarding_stays WHERE id = $1 AND organization_id = $2 AND branch_id = $3 FOR UPDATE`;

export const SELECT_BOARDING_PHOTO_ASSET_FOR_SHARE_SQL = `
  SELECT id, upload_status::text AS upload_status, is_locked_by_finalized_record,
         owner_resource_type, owner_resource_id,
         declared_mime_type, verified_mime_type
  FROM file_assets
  WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
  LIMIT 1
`;

export const ADD_BOARDING_DAILY_LOG_INSERT_BOARDING_DAILY_LOGS_SQL = `
  INSERT INTO boarding_daily_logs (
    id, organization_id, boarding_stay_id, log_date,
    appetite_notes, activity_notes, medication_given_notes,
    is_shared_with_customer, recorded_by_user_id, created_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, COALESCE($3::date, CURRENT_DATE),
    $4, $5, $6, $7, $8, NOW()
  )
  RETURNING id, boarding_stay_id, log_date, appetite_notes, activity_notes,
            medication_given_notes, is_shared_with_customer, recorded_by_user_id, created_at
`;

export const UPSERT_BOARDING_DEPOSIT_META_SQL = `
  INSERT INTO external_references (
    id, organization_id, provider, entity_type, entity_id,
    external_id, metadata, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1::uuid, 'INTERNAL_BOARDING', 'BOARDING_DEPOSIT', $2::uuid,
    ($2::uuid)::text, $3::jsonb, NOW(), NOW()
  )
  ON CONFLICT (organization_id, provider, entity_type, external_id) DO UPDATE SET
    metadata = EXCLUDED.metadata,
    updated_at = NOW()
`;

export const FIND_BOARDING_DEPOSIT_META_SQL = `
  SELECT entity_id AS reservation_id, metadata
  FROM external_references
  WHERE organization_id = $1
    AND provider = 'INTERNAL_BOARDING'
    AND entity_type = 'BOARDING_DEPOSIT'
    AND entity_id = ANY($2::uuid[])
`;

export const MARK_BOARDING_PHOTO_SHARED_SQL = `
  UPDATE file_assets
  SET owner_resource_type = 'BOARDING_STAY',
      owner_resource_id = $2,
      is_shared_with_customer = true,
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $3 AND deleted_at IS NULL
`;

export const INSERT_BOARDING_PET_PHOTO_SQL = `
  INSERT INTO pet_photos (
    id, organization_id, pet_id, file_asset_id, caption, is_primary, created_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, false, NOW())
`;

export const CHECK_OUT_BOARDING_STAY_SELECT_BOARDING_STAYS_SQL = `
  SELECT id, reservation_id, checked_out_at
  FROM boarding_stays
  WHERE id = $1 AND organization_id = $2 AND branch_id = $3
  FOR UPDATE
`;

export const CHECK_OUT_BOARDING_STAY_UPDATE_BOARDING_STAYS_SQL = `
  UPDATE boarding_stays
  SET checked_out_at = GREATEST(checked_in_at, NOW()),
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
  RETURNING id, organization_id, branch_id, reservation_id, pet_id,
            boarding_facility_room_id, checked_in_at, checked_out_at,
            check_in_assessment, created_at, updated_at
`;

export const CHECK_OUT_BOARDING_STAY_UPDATE_BOARDING_RESERVATIONS_SQL = `
  UPDATE boarding_reservations
  SET status = 'CHECKED_OUT'::"BoardingReservationStatus",
      version = version + 1,
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export function buildListGroomingBookingsSELECTGroomingBookingsSql(whereClause: string): string {
  return `SELECT gb.id, gb.organization_id, gb.branch_id, gb.customer_id, c.full_name AS customer_name,
                gb.pet_id, p.name AS pet_name, gb.service_id, s.name AS service_name,
                s.duration_minutes AS service_duration_minutes, s.default_price::text AS service_default_price,
                gb.station_resource_id, r.name AS station_name,
                gb.groomer_user_id, g.full_name AS groomer_name,
                gb.status::text AS status,
                gb.scheduled_starts_at, gb.scheduled_ends_at, gb.intake_condition_note,
                gb.completion_notes,
                COALESCE(gb.deposit_paid_amount, 0)::numeric(20,4)::text AS deposit_paid_amount,
                inv.id AS invoice_id, inv.invoice_number, inv.status::text AS invoice_status,
                gb.version, gb.created_at, gb.updated_at
         FROM grooming_bookings gb
         JOIN customers c ON c.id = gb.customer_id AND c.organization_id = gb.organization_id
         JOIN pets p ON p.id = gb.pet_id AND p.organization_id = gb.organization_id
         JOIN services s ON s.id = gb.service_id AND s.organization_id = gb.organization_id
         LEFT JOIN resources r ON r.id = gb.station_resource_id AND r.organization_id = gb.organization_id
         LEFT JOIN users g ON g.id = gb.groomer_user_id
         LEFT JOIN invoices inv
           ON inv.id = gb.invoice_id
          AND inv.organization_id = gb.organization_id
          AND inv.status <> 'VOIDED'::"InvoiceStatus"
         WHERE ${whereClause}
         ORDER BY gb.scheduled_starts_at DESC
         LIMIT 200`;
}

export function buildListBoardingReservationsSELECTBoardingReservationsSql(
  whereClause: string,
): string {
  return `SELECT br.id, br.organization_id, br.branch_id, br.customer_id, c.full_name AS customer_name,
                br.pet_id, p.name AS pet_name, br.status::text AS status,
                br.planned_check_in, br.planned_check_out, br.feeding_instructions,
                br.medication_instructions, br.special_notes, br.version, br.created_at, br.updated_at
         FROM boarding_reservations br
         JOIN customers c ON c.id = br.customer_id AND c.organization_id = br.organization_id
         JOIN pets p ON p.id = br.pet_id AND p.organization_id = br.organization_id
         WHERE ${whereClause}
         ORDER BY br.planned_check_in DESC
         LIMIT 200`;
}

export function buildListBoardingStaysSELECTBoardingStaysSql(whereClause: string): string {
  return `SELECT bs.id, bs.organization_id, bs.branch_id, bs.reservation_id,
                bs.pet_id, p.name AS pet_name,
                bs.boarding_facility_room_id, r.code AS room_code, r.name AS room_name,
                bs.checked_in_at, bs.checked_out_at, bs.check_in_assessment,
                bs.created_at, bs.updated_at
         FROM boarding_stays bs
         JOIN pets p ON p.id = bs.pet_id AND p.organization_id = bs.organization_id
         JOIN boarding_facility_rooms r
           ON r.id = bs.boarding_facility_room_id AND r.organization_id = bs.organization_id
         WHERE ${whereClause}
         ORDER BY bs.checked_in_at DESC
         LIMIT 200`;
}
