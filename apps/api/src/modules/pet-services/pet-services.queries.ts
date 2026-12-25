export const CREATE_GROOMING_BOOKING_SELECT_CUSTOMERS_SQL = `SELECT id FROM customers WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL`;

export const CREATE_GROOMING_BOOKING_SELECT_PETS_SQL = `SELECT id FROM pets WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL`;

export const CREATE_GROOMING_BOOKING_SELECT_SERVICES_SQL = `SELECT id FROM services WHERE id = $1 AND organization_id = $2 AND is_active = true AND deleted_at IS NULL`;

export const CREATE_GROOMING_BOOKING_SELECT_RESOURCES_SQL = `SELECT id FROM resources WHERE id = $1 AND organization_id = $2 AND branch_id = $3 AND is_active = true`;

export const LOCK_GROOMING_BOOKING_BRANCH_SQL = `SELECT pg_advisory_xact_lock(hashtext('grooming-slot:' || $1 || ':' || $2))`;

export const CHECK_GROOMING_BOOKING_OVERLAP_SQL = `
  SELECT id,
         ($3::uuid IS NOT NULL AND station_resource_id = $3::uuid) AS station_conflict,
         ($4::uuid IS NOT NULL AND groomer_user_id = $4::uuid) AS groomer_conflict
  FROM grooming_bookings
  WHERE organization_id = $1
    AND branch_id = $2
    AND status NOT IN ('COMPLETED'::"GroomingStatus", 'CANCELLED'::"GroomingStatus", 'NO_SHOW'::"GroomingStatus")
    AND scheduled_starts_at < $6::timestamptz
    AND scheduled_ends_at > $5::timestamptz
    AND (
      ($3::uuid IS NOT NULL AND station_resource_id = $3::uuid)
      OR ($4::uuid IS NOT NULL AND groomer_user_id = $4::uuid)
    )
  LIMIT 1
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
         gb.station_resource_id, gb.groomer_user_id, gb.status::text AS status,
         gb.scheduled_starts_at, gb.scheduled_ends_at, gb.intake_condition_note,
         gb.completion_notes, gb.version, gb.created_at, gb.updated_at
  FROM grooming_bookings gb
  JOIN customers c ON c.id = gb.customer_id AND c.organization_id = gb.organization_id
  JOIN pets p ON p.id = gb.pet_id AND p.organization_id = gb.organization_id
  JOIN services s ON s.id = gb.service_id AND s.organization_id = gb.organization_id
  WHERE gb.id = $1 AND gb.organization_id = $2 AND gb.branch_id = $3
`;

export const GET_GROOMING_BOOKING_IN_TX_SELECT_GROOMING_CHECKLISTS_SQL = `
  SELECT id, grooming_booking_id, phase, items_json, notes, created_at
  FROM grooming_checklists
  WHERE grooming_booking_id = $1 AND organization_id = $2
  ORDER BY created_at ASC
`;

export const TRANSITION_GROOMING_STATUS_SELECT_GROOMING_BOOKINGS_SQL = `
  SELECT status::text AS status, version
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

export const ADD_GROOMING_CHECKLIST_SELECT_GROOMING_BOOKINGS_SQL = `SELECT id FROM grooming_bookings WHERE id = $1 AND organization_id = $2 AND branch_id = $3`;

export const ADD_GROOMING_CHECKLIST_INSERT_GROOMING_CHECKLISTS_SQL = `
  INSERT INTO grooming_checklists (
    id, organization_id, grooming_booking_id, phase, items_json, notes, created_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4::jsonb, $5, NOW())
  RETURNING id, grooming_booking_id, phase, items_json, notes, created_at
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
         owner_resource_type, owner_resource_id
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
                gb.station_resource_id, gb.groomer_user_id, gb.status::text AS status,
                gb.scheduled_starts_at, gb.scheduled_ends_at, gb.intake_condition_note,
                gb.completion_notes, gb.version, gb.created_at, gb.updated_at
         FROM grooming_bookings gb
         JOIN customers c ON c.id = gb.customer_id AND c.organization_id = gb.organization_id
         JOIN pets p ON p.id = gb.pet_id AND p.organization_id = gb.organization_id
         JOIN services s ON s.id = gb.service_id AND s.organization_id = gb.organization_id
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
