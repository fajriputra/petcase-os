export const LIST_BLOOD_UNITS_SELECT_BLOOD_BANK_UNITS_SQL = `SELECT * FROM blood_bank_units WHERE organization_id = $1 AND branch_id = $2 ORDER BY expires_at ASC LIMIT 100`;

export const FIND_DUPLICATE_BLOOD_UNIT_SQL = `SELECT id, unit_code
         FROM blood_bank_units
         WHERE organization_id = $1
           AND LOWER(TRIM(unit_code)) = LOWER(TRIM($2))
           AND ($3::uuid IS NULL OR id <> $3)
         LIMIT 1`;

export const EXISTS_BLOOD_UNIT_CODE_SQL = `SELECT 1 AS exists_flag
         FROM blood_bank_units
         WHERE organization_id = $1
           AND UPPER(TRIM(unit_code)) = UPPER(TRIM($2))
         LIMIT 1`;

export const CREATE_BLOOD_UNIT_INSERT_BLOOD_BANK_UNITS_SQL = `INSERT INTO blood_bank_units (
           id, organization_id, branch_id, unit_code, species_code, blood_type,
           component_type, volume_ml, donor_pet_name, expires_at, status, notes, created_at, updated_at
         )
         VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, $9::timestamptz, 'AVAILABLE'::"BloodUnitStatus", $10, NOW(), NOW())
         RETURNING *`;

export const RECORD_TRANSFUSION_SELECT_BLOOD_BANK_UNITS_SQL = `SELECT *, (expires_at <= NOW()) AS is_expired FROM blood_bank_units WHERE organization_id = $1 AND id = $2 FOR UPDATE`;

export const RECORD_TRANSFUSION_SELECT_PET_SQL = `SELECT id
         FROM pets
         WHERE organization_id = $1
           AND id = $2
           AND deleted_at IS NULL
         LIMIT 1`;

export const RECORD_TRANSFUSION_SELECT_ADMISSION_SQL = `SELECT id
         FROM admissions
         WHERE organization_id = $1
           AND id = $2
           AND branch_id = $3
           AND pet_id = $4
         LIMIT 1`;

export const LOCK_BLOOD_UNIT_FOR_MUTATION_SQL = `SELECT bbu.*,
         EXISTS (
           SELECT 1
           FROM blood_transfusions bt
           WHERE bt.organization_id = bbu.organization_id
             AND bt.blood_unit_id = bbu.id
         ) AS has_transfusion
         FROM blood_bank_units bbu
         WHERE bbu.organization_id = $1 AND bbu.id = $2
         FOR UPDATE OF bbu`;

export function buildUpdateBloodUnitSql(setClause: string): string {
  return `UPDATE blood_bank_units
         SET ${setClause}
         WHERE organization_id = $1 AND id = $2 AND branch_id = $3
         RETURNING *`;
}

export const DELETE_BLOOD_UNIT_SQL = `DELETE FROM blood_bank_units
         WHERE organization_id = $1 AND id = $2 AND branch_id = $3`;

export const RECORD_TRANSFUSION_UPDATE_BLOOD_BANK_UNITS_SQL = `UPDATE blood_bank_units SET status = 'TRANSFUSED'::"BloodUnitStatus", updated_at = NOW() WHERE organization_id = $1 AND id = $2`;

export const RECORD_TRANSFUSION_INSERT_BLOOD_TRANSFUSIONS_SQL = `INSERT INTO blood_transfusions (
           id, organization_id, branch_id, blood_unit_id, pet_id, admission_id,
           crossmatch_result, volume_administered_ml, reaction_notes, administered_by_user_id, started_at
         )
         VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
         RETURNING *`;

export const LIST_TRANSFUSIONS_SELECT_BLOOD_TRANSFUSIONS_SQL = `SELECT * FROM blood_transfusions WHERE organization_id = $1 AND branch_id = $2 ORDER BY started_at DESC LIMIT 100`;

export const LIST_ICU_LOGS_SELECT_ICU_VENTILATOR_LOGS_SQL = `SELECT * FROM icu_ventilator_logs
         WHERE organization_id = $1 AND branch_id = $2
           AND ($3::uuid IS NULL OR admission_id = $3)
         ORDER BY recorded_at DESC LIMIT 100`;

export const CREATE_ICU_LOG_SELECT_ADMISSION_SQL = `SELECT id, status::text AS status FROM admissions WHERE organization_id = $1 AND id = $2 AND branch_id = $3 LIMIT 1`;

export const CREATE_ICU_LOG_INSERT_ICU_VENTILATOR_LOGS_SQL = `INSERT INTO icu_ventilator_logs (
           id, organization_id, branch_id, admission_id, ventilation_mode,
           fio2_percent, peep_cmh2o, tidal_volume_ml, respiratory_rate,
           spo2_percent, etco2_mmhg, map_mmhg, notes, recorded_by_user_id, recorded_at
         )
         VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, NOW())
         RETURNING *`;

export const LOCK_ICU_LOG_FOR_MUTATION_SQL = `SELECT l.*, a.status::text AS admission_status
         FROM icu_ventilator_logs l
         JOIN admissions a
           ON a.id = l.admission_id
          AND a.organization_id = l.organization_id
          AND a.branch_id = l.branch_id
         WHERE l.organization_id = $1 AND l.id = $2 AND l.branch_id = $3
         FOR UPDATE OF l FOR SHARE OF a`;

export function buildUpdateIcuLogSql(setClause: string): string {
  return `UPDATE icu_ventilator_logs
         SET ${setClause}
         WHERE organization_id = $1 AND id = $2 AND branch_id = $3
         RETURNING *`;
}

export const DELETE_ICU_LOG_SQL = `DELETE FROM icu_ventilator_logs
         WHERE organization_id = $1 AND id = $2 AND branch_id = $3`;

export const LIST_EQUIPMENTS_SELECT_MEDICAL_EQUIPMENTS_SQL = `SELECT * FROM medical_equipments WHERE organization_id = $1 AND branch_id = $2 ORDER BY name ASC LIMIT 100`;

export const FIND_DUPLICATE_EQUIPMENT_SQL = `SELECT id, asset_code
         FROM medical_equipments
         WHERE organization_id = $1
           AND LOWER(TRIM(asset_code)) = LOWER(TRIM($2))
           AND ($3::uuid IS NULL OR id <> $3)
         LIMIT 1`;

export const EXISTS_EQUIPMENT_ASSET_CODE_SQL = `SELECT 1 AS exists_flag
         FROM medical_equipments
         WHERE organization_id = $1
           AND UPPER(TRIM(asset_code)) = UPPER(TRIM($2))
         LIMIT 1`;

export const CREATE_EQUIPMENT_INSERT_MEDICAL_EQUIPMENTS_SQL = `INSERT INTO medical_equipments (
           id, organization_id, branch_id, asset_code, name, category,
           serial_number, manufacturer, calibration_interval_days, status, created_at, updated_at
         )
         VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, 'OPERATIONAL', NOW(), NOW())
         RETURNING *`;

export const RECORD_CALIBRATION_SELECT_MEDICAL_EQUIPMENTS_SQL = `SELECT * FROM medical_equipments WHERE organization_id = $1 AND id = $2 FOR UPDATE`;

export const SELECT_EQUIPMENT_IN_BRANCH_SQL = `SELECT id FROM medical_equipments WHERE organization_id = $1 AND id = $2 AND branch_id = $3 LIMIT 1`;

export function buildUpdateMedicalEquipmentSql(setClause: string): string {
  return `UPDATE medical_equipments
         SET ${setClause}
         WHERE organization_id = $1 AND id = $2 AND branch_id = $3
         RETURNING *`;
}

export const DELETE_EQUIPMENT_CALIBRATIONS_BY_EQUIPMENT_SQL = `DELETE FROM equipment_calibrations
         WHERE organization_id = $1 AND equipment_id = $2`;

export const DELETE_MEDICAL_EQUIPMENT_SQL = `DELETE FROM medical_equipments
         WHERE organization_id = $1 AND id = $2 AND branch_id = $3`;

export const LIST_EQUIPMENT_CALIBRATIONS_SQL = `SELECT * FROM equipment_calibrations
         WHERE organization_id = $1 AND equipment_id = $2
         ORDER BY calibrated_at DESC, created_at DESC LIMIT 100`;

export const RECORD_CALIBRATION_INSERT_EQUIPMENT_CALIBRATIONS_SQL = `INSERT INTO equipment_calibrations (
           id, organization_id, equipment_id, calibrated_at, next_due_at,
           technician_name, certificate_number, result_status, notes, recorded_by_user_id, created_at
         )
         VALUES (gen_random_uuid(), $1, $2, $3::date, $4::date, $5, $6, $7, $8, $9, NOW())
         RETURNING *`;

export const RECORD_CALIBRATION_UPDATE_MEDICAL_EQUIPMENTS_SQL = `UPDATE medical_equipments
         SET last_calibrated_at = $3::date,
             next_calibration_due_at = $4::date,
             status = $5,
             updated_at = NOW()
         WHERE organization_id = $1 AND id = $2`;

export const LIST_IMAGING_STUDIES_SELECT_IMAGING_STUDIES_SQL = `SELECT * FROM imaging_studies WHERE organization_id = $1 AND branch_id = $2 ORDER BY performed_at DESC LIMIT 100`;

export const CREATE_IMAGING_STUDY_INSERT_IMAGING_STUDIES_SQL = `INSERT INTO imaging_studies (
           id, organization_id, branch_id, pet_id, encounter_id, modality,
           study_instance_uid, body_part, pacs_viewer_url, performed_at, created_at
         )
         VALUES (gen_random_uuid(), $1, $2, $3, $4, $5::"ImagingModality", $6, $7, $8, NOW(), NOW())
         RETURNING *`;

export const REPORT_IMAGING_STUDY_SELECT_FOR_UPDATE_SQL = `SELECT id, reported_at
         FROM imaging_studies
         WHERE organization_id = $1 AND id = $2 AND branch_id = $3
         FOR UPDATE`;

export const REPORT_IMAGING_STUDY_UPDATE_IMAGING_STUDIES_SQL = `UPDATE imaging_studies
         SET findings = $3, impression = $4, reported_by_user_id = $5, reported_at = NOW()
         WHERE organization_id = $1 AND id = $2 AND branch_id = $6 AND reported_at IS NULL
         RETURNING *`;

export const SELECT_IMAGING_STUDY_IN_BRANCH_SQL = `SELECT *
         FROM imaging_studies
         WHERE organization_id = $1 AND id = $2 AND branch_id = $3
         LIMIT 1`;

export function buildUpdateImagingStudySql(setClause: string): string {
  return `UPDATE imaging_studies
         SET ${setClause}
         WHERE organization_id = $1 AND id = $2 AND branch_id = $3 AND reported_at IS NULL
         RETURNING *`;
}

export const DELETE_IMAGING_STUDY_SQL = `DELETE FROM imaging_studies
         WHERE organization_id = $1 AND id = $2 AND branch_id = $3 AND reported_at IS NULL`;

export const LIST_LAB_DEVICE_MESSAGES_SELECT_LAB_DEVICE_MESSAGES_SQL = `SELECT * FROM lab_device_messages WHERE organization_id = $1 AND branch_id = $2 ORDER BY received_at DESC LIMIT 50`;

export const INGEST_LAB_DEVICE_MESSAGE_SELECT_LAB_ORDERS_SQL = `SELECT id, status::text AS status FROM lab_orders WHERE organization_id = $1 AND id = $2 AND branch_id = $3 FOR UPDATE`;

export const INGEST_LAB_DEVICE_MESSAGE_INSERT_LAB_RESULTS_SQL = `INSERT INTO lab_results (
                 id, organization_id, lab_order_id, parameter_code, parameter_name,
                 result_value, unit, reference_range, flag, notes, recorded_at
               )
               VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8::"LabResultFlag", $9, NOW())`;

export const INGEST_LAB_DEVICE_MESSAGE_UPDATE_LAB_ORDERS_SQL = `UPDATE lab_orders SET status = 'RESULT_READY', updated_at = NOW() WHERE organization_id = $1 AND id = $2 AND branch_id = $3 AND status NOT IN ('VERIFIED'::"LabOrderStatus", 'CANCELLED'::"LabOrderStatus")`;

export const INGEST_LAB_DEVICE_MESSAGE_INSERT_LAB_DEVICE_MESSAGES_SQL = `INSERT INTO lab_device_messages (
           id, organization_id, branch_id, lab_order_id, device_name, protocol,
           raw_payload, parsed_results_json, imported_count, received_by_user_id, received_at
         )
         VALUES (gen_random_uuid(), $1, $2, $3, $4, $5::"LabDeviceProtocol", $6, $7::jsonb, $8, $9, NOW())
         RETURNING *`;
