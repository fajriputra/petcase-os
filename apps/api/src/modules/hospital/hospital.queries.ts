export const LIST_WARDS_SELECT_WARDS_SQL = `
  SELECT id, organization_id, branch_id, code, name, is_isolation, max_rooms, is_active
  FROM wards
  WHERE organization_id = $1 AND branch_id = $2 AND deleted_at IS NULL
  ORDER BY code ASC
`;

export function buildListWardsSql(whereClause: string): string {
  return `
    SELECT id, organization_id, branch_id, code, name, is_isolation, max_rooms, is_active
    FROM wards
    WHERE ${whereClause}
    ORDER BY code ASC
  `;
}

export const LIST_WARDS_SELECT_ROOMS_SQL = `
  SELECT id, ward_id, code, name, max_beds, is_active
  FROM rooms
  WHERE organization_id = $1 AND ward_id = ANY($2::uuid[]) AND deleted_at IS NULL
  ORDER BY code ASC
`;

export const LIST_WARDS_SELECT_BEDS_SQL = `
  SELECT b.id, b.room_id, b.code, b.daily_rate::text AS daily_rate, b.is_active,
         ba.admission_id AS active_admission_id, p.name AS active_pet_name
  FROM beds b
  LEFT JOIN bed_assignments ba
    ON ba.bed_id = b.id AND ba.organization_id = b.organization_id AND ba.released_at IS NULL
  LEFT JOIN admissions a
    ON a.id = ba.admission_id AND a.organization_id = b.organization_id
  LEFT JOIN pets p
    ON p.id = a.pet_id AND p.organization_id = b.organization_id
  WHERE b.organization_id = $1 AND b.room_id = ANY($2::uuid[]) AND b.deleted_at IS NULL
  ORDER BY b.code ASC
`;

export const FIND_DUPLICATE_WARD_SQL = `
  SELECT id, code, name
  FROM wards
  WHERE organization_id = $1
    AND branch_id = $2
    AND deleted_at IS NULL
    AND ($3::uuid IS NULL OR id <> $3)
    AND (
      ($4::text IS NOT NULL AND LOWER(TRIM(code)) = LOWER(TRIM($4)))
      OR ($5::text IS NOT NULL AND LOWER(TRIM(name)) = LOWER(TRIM($5)))
    )
  LIMIT 2
`;

export const EXISTS_WARD_CODE_ANY_SQL = `
  SELECT 1 AS exists_flag
  FROM wards
  WHERE organization_id = $1
    AND branch_id = $2
    AND UPPER(TRIM(code)) = UPPER(TRIM($3))
  LIMIT 1
`;

export const CREATE_WARD_INSERT_WARDS_SQL = `
  INSERT INTO wards (
    id, organization_id, branch_id, code, name, is_isolation, max_rooms, is_active, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6::int, true, NOW(), NOW())
  RETURNING id, organization_id, branch_id, code, name, is_isolation, max_rooms, is_active
`;

export const LOCK_WARD_FOR_UPDATE_IN_BRANCH_SQL = `
  SELECT id
  FROM wards
  WHERE id = $1 AND organization_id = $2 AND branch_id = $3 AND deleted_at IS NULL
  FOR UPDATE
`;

export const LOCK_WARD_ROOMS_FOR_UPDATE_SQL = `
  SELECT id
  FROM rooms
  WHERE organization_id = $1 AND ward_id = $2
  FOR UPDATE
`;

export const LOCK_WARD_BEDS_FOR_UPDATE_SQL = `
  SELECT b.id
  FROM beds b
  JOIN rooms r ON r.id = b.room_id AND r.organization_id = b.organization_id
  WHERE b.organization_id = $1 AND r.ward_id = $2
  FOR UPDATE OF b
`;

export const CHECK_WARD_OCCUPANCY_SQL = `
  SELECT
    EXISTS (
      SELECT 1
      FROM rooms r
      JOIN beds b ON b.room_id = r.id AND b.organization_id = r.organization_id
      JOIN bed_assignments ba ON ba.bed_id = b.id AND ba.organization_id = b.organization_id
      WHERE r.organization_id = $1
        AND r.ward_id = $2
        AND ba.released_at IS NULL
    ) AS has_active_occupancy,
    EXISTS (
      SELECT 1
      FROM rooms r
      JOIN beds b ON b.room_id = r.id AND b.organization_id = r.organization_id
      JOIN bed_assignments ba ON ba.bed_id = b.id AND ba.organization_id = b.organization_id
      WHERE r.organization_id = $1 AND r.ward_id = $2
    ) AS has_any_assignment
`;

export const COUNT_ACTIVE_WARD_ROOMS_SQL = `
  SELECT COUNT(*)::int AS count
  FROM rooms
  WHERE organization_id = $1 AND ward_id = $2 AND deleted_at IS NULL
`;

export const UPDATE_WARD_UPDATE_WARDS_SQL = `
  UPDATE wards
  SET code = COALESCE($1, code),
      name = COALESCE($2, name),
      is_isolation = COALESCE($3, is_isolation),
      is_active = COALESCE($4, is_active),
      max_rooms = CASE WHEN $5::boolean THEN $6::int ELSE max_rooms END,
      updated_at = NOW()
  WHERE id = $7 AND organization_id = $8 AND branch_id = $9 AND deleted_at IS NULL
  RETURNING id, organization_id, branch_id, code, name, is_isolation, max_rooms, is_active
`;

export const HARD_DELETE_WARD_BEDS_SQL = `
  DELETE FROM beds
  WHERE organization_id = $1
    AND room_id IN (SELECT id FROM rooms WHERE organization_id = $1 AND ward_id = $2)
`;

export const HARD_DELETE_WARD_ROOMS_SQL = `
  DELETE FROM rooms
  WHERE organization_id = $1 AND ward_id = $2
`;

export const HARD_DELETE_WARD_SQL = `
  DELETE FROM wards
  WHERE organization_id = $1 AND id = $2 AND branch_id = $3
`;

export const SOFT_DELETE_WARD_BEDS_SQL = `
  UPDATE beds
  SET is_active = false, deleted_at = COALESCE(deleted_at, NOW()), updated_at = NOW()
  WHERE organization_id = $1
    AND room_id IN (SELECT id FROM rooms WHERE organization_id = $1 AND ward_id = $2)
`;

export const SOFT_DELETE_WARD_ROOMS_SQL = `
  UPDATE rooms
  SET is_active = false, deleted_at = COALESCE(deleted_at, NOW()), updated_at = NOW()
  WHERE organization_id = $1 AND ward_id = $2
`;

export const SOFT_DELETE_WARD_SQL = `
  UPDATE wards
  SET is_active = false, deleted_at = NOW(), updated_at = NOW()
  WHERE organization_id = $1 AND id = $2 AND branch_id = $3 AND deleted_at IS NULL
`;

export const CREATE_ROOM_SELECT_WARDS_SQL = `
  SELECT id, code, max_rooms
  FROM wards
  WHERE id = $1 AND organization_id = $2 AND branch_id = $3 AND deleted_at IS NULL
  FOR UPDATE
`;

export const EXISTS_ROOM_CODE_ANY_SQL = `
  SELECT 1 AS exists_flag
  FROM rooms
  WHERE organization_id = $1
    AND ward_id = $2
    AND UPPER(TRIM(code)) = UPPER(TRIM($3))
  LIMIT 1
`;

export const FIND_DUPLICATE_ROOM_SQL = `
  SELECT id, code, name
  FROM rooms
  WHERE organization_id = $1
    AND ward_id = $2
    AND deleted_at IS NULL
    AND ($3::uuid IS NULL OR id <> $3)
    AND (
      ($4::text IS NOT NULL AND LOWER(TRIM(code)) = LOWER(TRIM($4)))
      OR ($5::text IS NOT NULL AND LOWER(TRIM(name)) = LOWER(TRIM($5)))
    )
  LIMIT 2
`;

export const CREATE_ROOM_INSERT_ROOMS_SQL = `
  INSERT INTO rooms (id, organization_id, ward_id, code, name, max_beds, is_active, created_at, updated_at)
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5::int, true, NOW(), NOW())
  RETURNING id, ward_id, code, name, max_beds, is_active
`;

export const LOCK_ROOM_FOR_UPDATE_IN_BRANCH_SQL = `
  SELECT r.id, r.ward_id
  FROM rooms r
  JOIN wards w ON w.id = r.ward_id AND w.organization_id = r.organization_id
  WHERE r.id = $1 AND r.organization_id = $2 AND w.branch_id = $3
    AND r.deleted_at IS NULL AND w.deleted_at IS NULL
  FOR UPDATE OF r
`;

export const LOCK_ROOM_BEDS_FOR_UPDATE_SQL = `
  SELECT id
  FROM beds
  WHERE organization_id = $1 AND room_id = $2
  FOR UPDATE
`;

export const CHECK_ROOM_OCCUPANCY_SQL = `
  SELECT
    EXISTS (
      SELECT 1
      FROM beds b
      JOIN bed_assignments ba ON ba.bed_id = b.id AND ba.organization_id = b.organization_id
      WHERE b.organization_id = $1 AND b.room_id = $2 AND ba.released_at IS NULL
    ) AS has_active_occupancy,
    EXISTS (
      SELECT 1
      FROM beds b
      JOIN bed_assignments ba ON ba.bed_id = b.id AND ba.organization_id = b.organization_id
      WHERE b.organization_id = $1 AND b.room_id = $2
    ) AS has_any_assignment
`;

export const COUNT_ACTIVE_ROOM_BEDS_SQL = `
  SELECT COUNT(*)::int AS count
  FROM beds
  WHERE organization_id = $1 AND room_id = $2 AND deleted_at IS NULL
`;

export const UPDATE_ROOM_UPDATE_ROOMS_SQL = `
  UPDATE rooms r
  SET code = COALESCE($1, r.code),
      name = COALESCE($2, r.name),
      max_beds = CASE WHEN $3::boolean THEN $4::int ELSE r.max_beds END,
      updated_at = NOW()
  FROM wards w
  WHERE r.id = $5 AND r.organization_id = $6 AND w.id = r.ward_id
    AND w.organization_id = r.organization_id AND w.branch_id = $7
    AND r.deleted_at IS NULL AND w.deleted_at IS NULL
  RETURNING r.id, r.ward_id, r.code, r.name, r.max_beds, r.is_active
`;

export const HARD_DELETE_ROOM_BEDS_SQL = `
  DELETE FROM beds
  WHERE organization_id = $1 AND room_id = $2
`;

export const HARD_DELETE_ROOM_SQL = `
  DELETE FROM rooms
  WHERE organization_id = $1 AND id = $2
`;

export const SOFT_DELETE_ROOM_BEDS_SQL = `
  UPDATE beds
  SET is_active = false, deleted_at = COALESCE(deleted_at, NOW()), updated_at = NOW()
  WHERE organization_id = $1 AND room_id = $2
`;

export const SOFT_DELETE_ROOM_SQL = `
  UPDATE rooms
  SET is_active = false, deleted_at = NOW(), updated_at = NOW()
  WHERE organization_id = $1 AND id = $2 AND deleted_at IS NULL
`;

export const CREATE_BED_SELECT_ROOMS_SQL = `
  SELECT r.id, r.code, r.max_beds
  FROM rooms r
  JOIN wards w ON w.id = r.ward_id AND w.organization_id = r.organization_id
  WHERE r.id = $1 AND r.organization_id = $2 AND w.branch_id = $3
    AND r.deleted_at IS NULL AND w.deleted_at IS NULL
  FOR UPDATE OF r
`;

export const EXISTS_BED_CODE_ANY_SQL = `
  SELECT 1 AS exists_flag
  FROM beds
  WHERE organization_id = $1
    AND room_id = $2
    AND UPPER(TRIM(code)) = UPPER(TRIM($3))
  LIMIT 1
`;

export const FIND_DUPLICATE_BED_SQL = `
  SELECT id, code
  FROM beds
  WHERE organization_id = $1
    AND room_id = $2
    AND deleted_at IS NULL
    AND ($3::uuid IS NULL OR id <> $3)
    AND LOWER(TRIM(code)) = LOWER(TRIM($4))
  LIMIT 1
`;

export const CREATE_BED_INSERT_BEDS_SQL = `
  INSERT INTO beds (id, organization_id, room_id, code, daily_rate, is_active, created_at, updated_at)
  VALUES (gen_random_uuid(), $1, $2, $3, $4::numeric(20,4), true, NOW(), NOW())
  RETURNING id, room_id, code, daily_rate::text AS daily_rate, is_active
`;

export const LOCK_BED_FOR_UPDATE_IN_BRANCH_SQL = `
  SELECT b.id, b.room_id,
         EXISTS (
           SELECT 1
           FROM bed_assignments ba
           WHERE ba.organization_id = b.organization_id
             AND ba.bed_id = b.id
             AND ba.released_at IS NULL
         ) AS has_active_assignment
  FROM beds b
  JOIN rooms r ON r.id = b.room_id AND r.organization_id = b.organization_id
  JOIN wards w ON w.id = r.ward_id AND w.organization_id = r.organization_id
  WHERE b.id = $1 AND b.organization_id = $2 AND w.branch_id = $3
    AND b.deleted_at IS NULL AND r.deleted_at IS NULL AND w.deleted_at IS NULL
  FOR UPDATE OF b
`;

export const LOCK_BED_FOR_DELETE_IN_BRANCH_SQL = `
  SELECT b.id,
         EXISTS (
           SELECT 1
           FROM bed_assignments ba
           WHERE ba.organization_id = b.organization_id
             AND ba.bed_id = b.id
             AND ba.released_at IS NULL
         ) AS has_active_assignment,
         EXISTS (
           SELECT 1
           FROM bed_assignments ba
           WHERE ba.organization_id = b.organization_id
             AND ba.bed_id = b.id
         ) AS has_any_assignment
  FROM beds b
  JOIN rooms r ON r.id = b.room_id AND r.organization_id = b.organization_id
  JOIN wards w ON w.id = r.ward_id AND w.organization_id = r.organization_id
  WHERE b.id = $1 AND b.organization_id = $2 AND w.branch_id = $3 AND b.deleted_at IS NULL
  FOR UPDATE OF b
`;

export const HARD_DELETE_BED_SQL = `
  DELETE FROM beds
  WHERE organization_id = $1 AND id = $2
`;

export const SOFT_DELETE_BED_SQL = `
  UPDATE beds
  SET is_active = false, deleted_at = NOW(), updated_at = NOW()
  WHERE organization_id = $1 AND id = $2 AND deleted_at IS NULL
`;

export const UPDATE_BED_UPDATE_BEDS_SQL = `
  UPDATE beds b
  SET code = COALESCE($1, b.code),
      daily_rate = COALESCE($2::numeric(20,4), b.daily_rate),
      is_active = COALESCE($3, b.is_active),
      updated_at = NOW()
  FROM rooms r
  JOIN wards w ON w.id = r.ward_id AND w.organization_id = r.organization_id
  WHERE b.id = $4 AND b.organization_id = $5 AND b.room_id = r.id
    AND w.branch_id = $6 AND b.deleted_at IS NULL
  RETURNING b.id, b.room_id, b.code, b.daily_rate::text AS daily_rate, b.is_active
`;

export const VALIDATE_ACTIVE_BED_IN_BRANCH_SELECT_BEDS_SQL = `
  SELECT b.id
  FROM beds b
  JOIN rooms r ON r.id = b.room_id AND r.organization_id = b.organization_id
  JOIN wards w ON w.id = r.ward_id AND w.organization_id = r.organization_id
  WHERE b.id = $1 AND b.organization_id = $2 AND w.branch_id = $3
    AND b.is_active = true AND b.deleted_at IS NULL
    AND r.is_active = true AND r.deleted_at IS NULL
    AND w.is_active = true AND w.deleted_at IS NULL
  FOR SHARE OF b, r, w
`;

export const CREATE_ADMISSION_SELECT_PETS_SQL = `SELECT id FROM pets WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL`;

export const CREATE_ADMISSION_ADVISORY_LOCK_PET_SQL = `SELECT pg_advisory_xact_lock(hashtext('pet-admission:' || $1 || ':' || $2))`;

export const CREATE_ADMISSION_FIND_ACTIVE_FOR_PET_SQL = `
  SELECT id
  FROM admissions
  WHERE organization_id = $1
    AND pet_id = $2
    AND status NOT IN ('DISCHARGED'::"AdmissionStatus", 'DECEASED'::"AdmissionStatus", 'TRANSFERRED'::"AdmissionStatus")
  LIMIT 1
`;

export const CREATE_ADMISSION_INSERT_ADMISSIONS_SQL = `
  INSERT INTO admissions (
    id, organization_id, branch_id, pet_id, attending_user_id,
    status, acuity_level, admitted_at, reason, version, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4,
    'ADMITTED'::"AdmissionStatus", $5::"AcuityLevel", NOW(), $6, 1, NOW(), NOW()
  )
  RETURNING id
`;

export const CREATE_ADMISSION_INSERT_BED_ASSIGNMENTS_SQL = `
  INSERT INTO bed_assignments (
    id, organization_id, admission_id, bed_id, assigned_at, created_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, NOW(), NOW())
`;

export const GET_ADMISSION_IN_TX_SELECT_ADMISSIONS_SQL = `
  SELECT a.id, a.organization_id, a.branch_id, a.pet_id, p.name AS pet_name,
         a.attending_user_id, a.status::text AS status, a.acuity_level::text AS acuity_level,
         a.admitted_at, a.discharged_at, a.reason, a.version,
         inv.id AS invoice_id, inv.invoice_number, inv.status::text AS invoice_status,
         a.created_at, a.updated_at
  FROM admissions a
  JOIN pets p ON p.id = a.pet_id AND p.organization_id = a.organization_id
  LEFT JOIN invoices inv
    ON inv.id = a.invoice_id
   AND inv.organization_id = a.organization_id
   AND inv.status <> 'VOIDED'::"InvoiceStatus"
  WHERE a.id = $1 AND a.organization_id = $2
`;

export const GET_ADMISSION_IN_TX_SELECT_BED_ASSIGNMENTS_SQL = `
  SELECT ba.id, ba.admission_id, ba.bed_id, b.code AS bed_code, r.name AS room_name,
         w.name AS ward_name, w.id AS ward_id, ba.assigned_at, ba.released_at, ba.transfer_reason
  FROM bed_assignments ba
  JOIN beds b ON b.id = ba.bed_id AND b.organization_id = ba.organization_id
  JOIN rooms r ON r.id = b.room_id AND r.organization_id = ba.organization_id
  JOIN wards w ON w.id = r.ward_id AND w.organization_id = ba.organization_id
  WHERE ba.admission_id = $1 AND ba.organization_id = $2
  ORDER BY ba.assigned_at DESC
`;

export const GET_ADMISSION_IN_TX_SELECT_PATIENT_MONITORINGS_SQL = `
  SELECT id, admission_id, observation_code, numeric_value::text AS numeric_value,
         text_value, unit, observed_at, recorded_by, created_at
  FROM patient_monitorings
  WHERE admission_id = $1 AND organization_id = $2
  ORDER BY observed_at DESC LIMIT 100
`;

export const GET_ADMISSION_IN_TX_SELECT_NURSING_NOTES_SQL = `
  SELECT id, admission_id, author_user_id, content, recorded_at
  FROM nursing_notes
  WHERE admission_id = $1 AND organization_id = $2
  ORDER BY recorded_at DESC LIMIT 100
`;

export const GET_ADMISSION_IN_TX_SELECT_DOCTOR_ROUNDS_SQL = `
  SELECT id, admission_id, author_user_id, assessment, plan_update, rounded_at
  FROM doctor_rounds
  WHERE admission_id = $1 AND organization_id = $2
  ORDER BY rounded_at DESC LIMIT 100
`;

export const GET_ADMISSION_IN_TX_SELECT_HANDOVERS_SQL = `
  SELECT id, admission_id, from_user_id, to_user_id, summary, pending_tasks, handed_over_at
  FROM handovers
  WHERE admission_id = $1 AND organization_id = $2
  ORDER BY handed_over_at DESC LIMIT 50
`;

export const GET_ADMISSION_IN_TX_SELECT_FEEDING_SCHEDULES_SQL = `
  SELECT id, admission_id, diet_description, amount_notes, frequency_notes, is_active, created_at
  FROM feeding_schedules
  WHERE admission_id = $1 AND organization_id = $2
  ORDER BY created_at DESC
`;

export const GET_ADMISSION_IN_TX_SELECT_FLUID_THERAPY_RECORDS_SQL = `
  SELECT id, admission_id, fluid_type, rate_ml_per_hour::text AS rate_ml_per_hour,
         volume_ml::text AS volume_ml, started_at, ended_at, recorded_by_user_id, notes
  FROM fluid_therapy_records
  WHERE admission_id = $1 AND organization_id = $2
  ORDER BY started_at DESC
`;

export const LOCK_ADMISSION_FOR_MUTATION_SQL = `
  SELECT id, pet_id, status::text AS status, version
  FROM admissions
  WHERE id = $1 AND organization_id = $2 AND branch_id = $3
  FOR UPDATE
`;

export function buildUpdateAdmissionSql(setClause: string): string {
  return `
    UPDATE admissions
    SET ${setClause}
    WHERE id = $1 AND organization_id = $2 AND branch_id = $3
  `;
}

export const CHECK_ADMISSION_DEPENDENCIES_SQL = `
  SELECT
    (
      EXISTS (SELECT 1 FROM encounters WHERE organization_id = $1 AND admission_id = $2)
      OR EXISTS (SELECT 1 FROM surgeries WHERE organization_id = $1 AND admission_id = $2)
      OR EXISTS (SELECT 1 FROM consents WHERE organization_id = $1 AND admission_id = $2)
      OR EXISTS (SELECT 1 FROM discharge_summaries WHERE organization_id = $1 AND admission_id = $2)
      OR EXISTS (SELECT 1 FROM medication_administrations WHERE organization_id = $1 AND admission_id = $2)
      OR EXISTS (SELECT 1 FROM blood_transfusions WHERE organization_id = $1 AND admission_id = $2)
    ) AS has_clinical_dependencies,
    EXISTS (SELECT 1 FROM patient_monitorings WHERE organization_id = $1 AND admission_id = $2) AS has_monitorings,
    EXISTS (SELECT 1 FROM handovers WHERE organization_id = $1 AND admission_id = $2) AS has_handovers,
    EXISTS (SELECT 1 FROM icu_ventilator_logs WHERE organization_id = $1 AND admission_id = $2) AS has_icu_logs,
    (
      EXISTS (
        SELECT 1
        FROM invoice_lines
        WHERE organization_id = $1
          AND source_type = 'ADMISSION'
          AND source_id = $2
          AND is_active_claim = true
      )
      OR EXISTS (
        SELECT 1
        FROM admissions a
        JOIN invoices inv
          ON inv.id = a.invoice_id
         AND inv.organization_id = a.organization_id
         AND inv.status <> 'VOIDED'::"InvoiceStatus"
        WHERE a.organization_id = $1
          AND a.id = $2
      )
    ) AS has_active_invoice
`;

export const VALIDATE_ADMISSION_FOR_PET_IN_BRANCH_SQL = `
  SELECT id
  FROM admissions
  WHERE id = $1
    AND organization_id = $2
    AND branch_id = $3
    AND pet_id = $4
  LIMIT 1
`;

export const VALIDATE_ORG_ACTIVE_MEMBER_SQL = `
  SELECT 1 AS ok
  FROM memberships
  WHERE organization_id = $1
    AND user_id = $2
    AND status = 'ACTIVE'::"MembershipStatus"
  LIMIT 1
`;

export const UNLINK_EMERGENCY_CASES_BY_ADMISSION_SQL = `
  UPDATE emergency_cases
  SET admission_id = NULL, updated_at = NOW()
  WHERE organization_id = $1 AND admission_id = $2
`;

export const DELETE_BED_ASSIGNMENTS_BY_ADMISSION_SQL = `
  DELETE FROM bed_assignments
  WHERE organization_id = $1 AND admission_id = $2
`;

export const DELETE_NURSING_NOTES_BY_ADMISSION_SQL = `
  DELETE FROM nursing_notes
  WHERE organization_id = $1 AND admission_id = $2
`;

export const DELETE_DOCTOR_ROUNDS_BY_ADMISSION_SQL = `
  DELETE FROM doctor_rounds
  WHERE organization_id = $1 AND admission_id = $2
`;

export const DELETE_FEEDING_SCHEDULES_BY_ADMISSION_SQL = `
  DELETE FROM feeding_schedules
  WHERE organization_id = $1 AND admission_id = $2
`;

export const DELETE_FLUID_THERAPY_RECORDS_BY_ADMISSION_SQL = `
  DELETE FROM fluid_therapy_records
  WHERE organization_id = $1 AND admission_id = $2
`;

export const DELETE_ADMISSION_SQL = `
  DELETE FROM admissions
  WHERE organization_id = $1 AND id = $2 AND branch_id = $3
`;

export const UPDATE_ADMISSION_STATUS_SELECT_ADMISSIONS_SQL = `
  SELECT status::text AS status, version
  FROM admissions
  WHERE id = $1 AND organization_id = $2 AND branch_id = $3
  FOR UPDATE
`;

export const UPDATE_ADMISSION_STATUS_UPDATE_ADMISSIONS_SQL = `
  UPDATE admissions
  SET status = COALESCE($1::"AdmissionStatus", status),
      acuity_level = COALESCE($2::"AcuityLevel", acuity_level),
      version = version + 1,
      updated_at = NOW()
  WHERE id = $3 AND organization_id = $4
`;

export const ASSIGN_OR_TRANSFER_BED_SELECT_ADMISSIONS_SQL = `
  SELECT status::text AS status
  FROM admissions
  WHERE id = $1 AND organization_id = $2 AND branch_id = $3
  FOR UPDATE
`;

export const ASSIGN_OR_TRANSFER_BED_UPDATE_BED_ASSIGNMENTS_SQL = `
  UPDATE bed_assignments
  SET released_at = GREATEST(assigned_at, NOW()),
      transfer_reason = COALESCE($1, transfer_reason)
  WHERE organization_id = $2 AND admission_id = $3 AND released_at IS NULL
`;

export const ASSIGN_OR_TRANSFER_BED_INSERT_BED_ASSIGNMENTS_SQL = `
  INSERT INTO bed_assignments (
    id, organization_id, admission_id, bed_id, assigned_at, transfer_reason, created_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, NOW(), $4, NOW())
  RETURNING id, admission_id, bed_id, assigned_at, released_at, transfer_reason
`;

export const ENSURE_ACTIVE_ADMISSION_IN_BRANCH_SELECT_ADMISSIONS_SQL = `
  SELECT status::text AS status
  FROM admissions
  WHERE id = $1 AND organization_id = $2 AND branch_id = $3
`;

export const ADD_MONITORING_INSERT_PATIENT_MONITORINGS_SQL = `
  INSERT INTO patient_monitorings (
    id, organization_id, admission_id, observation_code,
    numeric_value, text_value, unit, observed_at, recorded_by, created_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3,
    $4::numeric(20,6), $5, $6, COALESCE($7::timestamptz, NOW()), $8, NOW()
  )
  RETURNING id, admission_id, observation_code, numeric_value::text AS numeric_value,
            text_value, unit, observed_at, recorded_by, created_at
`;

export const ADD_NURSING_NOTE_INSERT_NURSING_NOTES_SQL = `
  INSERT INTO nursing_notes (id, organization_id, admission_id, author_user_id, content, recorded_at, created_at)
  VALUES (gen_random_uuid(), $1, $2, $3, $4, NOW(), NOW())
  RETURNING id, admission_id, author_user_id, content, recorded_at
`;

export const ADD_DOCTOR_ROUND_INSERT_DOCTOR_ROUNDS_SQL = `
  INSERT INTO doctor_rounds (id, organization_id, admission_id, author_user_id, assessment, plan_update, rounded_at, created_at)
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, NOW(), NOW())
  RETURNING id, admission_id, author_user_id, assessment, plan_update, rounded_at
`;

export const ADD_HANDOVER_INSERT_HANDOVERS_SQL = `
  INSERT INTO handovers (id, organization_id, admission_id, from_user_id, to_user_id, summary, pending_tasks, handed_over_at)
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, NOW())
  RETURNING id, admission_id, from_user_id, to_user_id, summary, pending_tasks, handed_over_at
`;

export const ADD_FEEDING_SCHEDULE_INSERT_FEEDING_SCHEDULES_SQL = `
  INSERT INTO feeding_schedules (
    id, organization_id, admission_id, diet_description, amount_notes,
    frequency_notes, is_active, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, true, NOW(), NOW())
  RETURNING id, admission_id, diet_description, amount_notes, frequency_notes, is_active, created_at
`;

export const ADD_FLUID_THERAPY_INSERT_FLUID_THERAPY_RECORDS_SQL = `
  INSERT INTO fluid_therapy_records (
    id, organization_id, admission_id, fluid_type, rate_ml_per_hour, volume_ml,
    started_at, ended_at, recorded_by_user_id, notes, created_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4::numeric(12,4), $5::numeric(12,4),
    COALESCE($6::timestamptz, NOW()), $7::timestamptz, $8, $9, NOW()
  )
  RETURNING id, admission_id, fluid_type, rate_ml_per_hour::text AS rate_ml_per_hour,
            volume_ml::text AS volume_ml, started_at, ended_at, recorded_by_user_id, notes
`;

export const DISCHARGE_ADMISSION_SELECT_ADMISSIONS_SQL = `
  SELECT status::text AS status, version, pet_id
  FROM admissions
  WHERE id = $1 AND organization_id = $2 AND branch_id = $3
  FOR UPDATE
`;

export const DISCHARGE_ADMISSION_UPDATE_BED_ASSIGNMENTS_SQL = `
  UPDATE bed_assignments
  SET released_at = GREATEST(assigned_at, NOW())
  WHERE organization_id = $1 AND admission_id = $2 AND released_at IS NULL
`;

export const DISCHARGE_ADMISSION_UPDATE_ADMISSIONS_SQL = `
  UPDATE admissions
  SET status = $1::"AdmissionStatus",
      discharged_at = GREATEST(admitted_at, NOW()),
      version = version + 1,
      updated_at = NOW()
  WHERE id = $2 AND organization_id = $3
`;

export const LIST_EMERGENCY_CASES_SELECT_EMERGENCY_CASES_SQL = `
  SELECT ec.id, ec.organization_id, ec.branch_id, ec.pet_id, p.name AS pet_name,
         ec.admission_id, ec.arrival_at, ec.chief_complaint,
         ec.acuity_level::text AS acuity_level, ec.status,
         inv.id AS invoice_id, inv.invoice_number, inv.status::text AS invoice_status,
         ec.created_at, ec.updated_at
  FROM emergency_cases ec
  JOIN pets p ON p.id = ec.pet_id AND p.organization_id = ec.organization_id
  LEFT JOIN invoices inv
    ON inv.id = ec.invoice_id
   AND inv.organization_id = ec.organization_id
   AND inv.status <> 'VOIDED'::"InvoiceStatus"
  WHERE ec.organization_id = $1 AND ec.branch_id = $2
  ORDER BY ec.arrival_at DESC
  LIMIT 100
`;

export const LIST_EMERGENCY_CASES_SELECT_TRIAGE_ASSESSMENTS_SQL = `
  SELECT id, emergency_case_id, acuity_level::text AS acuity_level,
         vitals_summary, notes, assessed_by_user_id, assessed_at
  FROM triage_assessments
  WHERE organization_id = $1 AND emergency_case_id = ANY($2::uuid[])
  ORDER BY assessed_at DESC
`;

export const CREATE_EMERGENCY_CASE_SELECT_PETS_SQL = `SELECT id, name FROM pets WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL`;

export const CREATE_EMERGENCY_CASE_INSERT_EMERGENCY_CASES_SQL = `
  INSERT INTO emergency_cases (
    id, organization_id, branch_id, pet_id, admission_id, arrival_at,
    chief_complaint, acuity_level, status, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, NOW(),
    $5, $6::"AcuityLevel", 'ACTIVE', NOW(), NOW()
  )
  RETURNING id, organization_id, branch_id, pet_id, admission_id, arrival_at,
            chief_complaint, acuity_level::text AS acuity_level, status, created_at, updated_at
`;

export const ADD_TRIAGE_ASSESSMENT_SELECT_EMERGENCY_CASES_SQL = `SELECT id FROM emergency_cases WHERE id = $1 AND organization_id = $2 AND branch_id = $3`;

export const ADD_TRIAGE_ASSESSMENT_INSERT_TRIAGE_ASSESSMENTS_SQL = `
  INSERT INTO triage_assessments (
    id, organization_id, emergency_case_id, acuity_level,
    vitals_summary, notes, assessed_by_user_id, assessed_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3::"AcuityLevel", $4::jsonb, $5, $6, NOW())
  RETURNING id, emergency_case_id, acuity_level::text AS acuity_level,
            vitals_summary, notes, assessed_by_user_id, assessed_at
`;

export const ADD_TRIAGE_ASSESSMENT_UPDATE_EMERGENCY_CASES_SQL = `
  UPDATE emergency_cases
  SET acuity_level = $1::"AcuityLevel", updated_at = NOW()
  WHERE id = $2 AND organization_id = $3
`;

export const LOCK_EMERGENCY_CASE_FOR_MUTATION_SQL = `
  SELECT ec.id, ec.pet_id, p.name AS pet_name, ec.status
  FROM emergency_cases ec
  JOIN pets p ON p.id = ec.pet_id AND p.organization_id = ec.organization_id
  WHERE ec.id = $1 AND ec.organization_id = $2 AND ec.branch_id = $3
  FOR UPDATE OF ec
`;

export const CHECK_EMERGENCY_CASE_ACTIVE_INVOICE_SQL = `
  SELECT inv.invoice_number
  FROM emergency_cases ec
  JOIN invoices inv
    ON inv.id = ec.invoice_id
   AND inv.organization_id = ec.organization_id
   AND inv.status <> 'VOIDED'::"InvoiceStatus"
  WHERE ec.id = $1 AND ec.organization_id = $2 AND ec.branch_id = $3
  LIMIT 1
`;

export const UPDATE_EMERGENCY_CASE_SQL = `
  WITH updated AS (
    UPDATE emergency_cases
    SET chief_complaint = COALESCE($1, chief_complaint),
        acuity_level = COALESCE($2::"AcuityLevel", acuity_level),
        status = COALESCE($3, status),
        updated_at = NOW()
    WHERE id = $4 AND organization_id = $5 AND branch_id = $6
    RETURNING id, organization_id, branch_id, pet_id, admission_id, arrival_at,
              chief_complaint, acuity_level::text AS acuity_level, status,
              invoice_id, created_at, updated_at
  )
  SELECT u.id, u.organization_id, u.branch_id, u.pet_id, u.admission_id, u.arrival_at,
         u.chief_complaint, u.acuity_level, u.status,
         inv.id AS invoice_id, inv.invoice_number, inv.status::text AS invoice_status,
         u.created_at, u.updated_at
  FROM updated u
  LEFT JOIN invoices inv
    ON inv.id = u.invoice_id
   AND inv.organization_id = u.organization_id
   AND inv.status <> 'VOIDED'::"InvoiceStatus"
`;

export const DELETE_TRIAGE_ASSESSMENTS_BY_EMERGENCY_CASE_SQL = `
  DELETE FROM triage_assessments
  WHERE organization_id = $1 AND emergency_case_id = $2
`;

export const DELETE_EMERGENCY_CASE_SQL = `
  DELETE FROM emergency_cases
  WHERE organization_id = $1 AND id = $2 AND branch_id = $3
`;

export function buildListAdmissionsSELECTAdmissionsSql(whereClause: string): string {
  return `SELECT a.id, a.organization_id, a.branch_id, a.pet_id, p.name AS pet_name,
                a.attending_user_id, a.status::text AS status, a.acuity_level::text AS acuity_level,
                a.admitted_at, a.discharged_at, a.reason, a.version,
                b.id AS active_bed_id, b.code AS active_bed_code,
                w.id AS active_ward_id, w.name AS active_ward_name,
                inv.id AS invoice_id, inv.invoice_number, inv.status::text AS invoice_status,
                a.created_at, a.updated_at
         FROM admissions a
         JOIN pets p ON p.id = a.pet_id AND p.organization_id = a.organization_id
         LEFT JOIN bed_assignments ba
           ON ba.admission_id = a.id AND ba.organization_id = a.organization_id AND ba.released_at IS NULL
         LEFT JOIN beds b ON b.id = ba.bed_id AND b.organization_id = a.organization_id
         LEFT JOIN rooms r ON r.id = b.room_id AND r.organization_id = a.organization_id
         LEFT JOIN wards w ON w.id = r.ward_id AND w.organization_id = a.organization_id
         LEFT JOIN invoices inv
           ON inv.id = a.invoice_id
          AND inv.organization_id = a.organization_id
          AND inv.status <> 'VOIDED'::"InvoiceStatus"
         WHERE ${whereClause}
         ORDER BY a.admitted_at DESC
         LIMIT 200`;
}
