export const CREATE_SURGERY_SELECT_PETS_SQL = `SELECT id FROM pets WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL`;

export const VALIDATE_ORG_ACTIVE_MEMBERS_BY_IDS_SQL = `
  SELECT user_id
  FROM memberships
  WHERE organization_id = $1
    AND user_id = ANY($2::uuid[])
    AND status = 'ACTIVE'::"MembershipStatus"
`;

export const VALIDATE_ENCOUNTER_FOR_PET_IN_BRANCH_SQL = `
  SELECT id
  FROM encounters
  WHERE id = $1
    AND organization_id = $2
    AND branch_id = $3
    AND pet_id = $4
  LIMIT 1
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

export const VALIDATE_OPERATING_ROOM_IN_BRANCH_SQL = `
  SELECT id
  FROM resources
  WHERE id = $1
    AND organization_id = $2
    AND branch_id = $3
    AND is_active = true
    AND deleted_at IS NULL
  LIMIT 1
`;

export const CREATE_SURGERY_INSERT_SURGERIES_SQL = `
  INSERT INTO surgeries (
    id, organization_id, branch_id, pet_id, encounter_id, admission_id,
    operating_room_id, status, procedure_name, scheduled_at, notes,
    version, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, $5,
    $6, $7::"SurgeryStatus", $8, $9::timestamptz, $10,
    1, NOW(), NOW()
  )
  RETURNING id
`;

export const GET_SURGERY_IN_TX_SELECT_SURGERIES_SQL = `
  SELECT s.id, s.organization_id, s.branch_id, s.pet_id, p.name AS pet_name,
         s.encounter_id, s.admission_id, s.operating_room_id, s.status::text AS status,
         s.procedure_name, s.scheduled_at, s.started_at, s.completed_at, s.notes,
         inv.id AS invoice_id, inv.invoice_number, inv.status::text AS invoice_status,
         s.version, s.created_at, s.updated_at
  FROM surgeries s
  JOIN pets p ON p.id = s.pet_id AND p.organization_id = s.organization_id
  LEFT JOIN invoices inv
    ON inv.id = s.invoice_id
   AND inv.organization_id = s.organization_id
   AND inv.status <> 'VOIDED'::"InvoiceStatus"
  WHERE s.id = $1 AND s.organization_id = $2
`;

export const GET_SURGERY_IN_TX_SELECT_SURGERY_TEAM_MEMBERS_SQL = `
  SELECT tm.id, tm.surgery_id, tm.user_id, u.full_name AS user_name,
         tm.role_in_surgery, tm.created_at
  FROM surgery_team_members tm
  LEFT JOIN users u ON u.id = tm.user_id
  WHERE tm.surgery_id = $1 AND tm.organization_id = $2
  ORDER BY tm.created_at ASC
`;

export const GET_SURGERY_IN_TX_SELECT_SURGERY_CHECKLISTS_SQL = `
  SELECT id, surgery_id, phase, items_json, completed_by_user_id, completed_at
  FROM surgery_checklists
  WHERE surgery_id = $1 AND organization_id = $2
  ORDER BY completed_at ASC
`;

export const GET_SURGERY_IN_TX_SELECT_ANESTHESIA_RECORDS_SQL = `
  SELECT id, surgery_id, clinician_user_id, protocol_summary, induction_at,
         extubation_at, complications, finalized_at, created_at
  FROM anesthesia_records
  WHERE surgery_id = $1 AND organization_id = $2
  ORDER BY created_at ASC
`;

export const GET_SURGERY_IN_TX_SELECT_SURGICAL_NOTES_SQL = `
  SELECT id, surgery_id, author_user_id, findings, procedure_steps,
         closure_notes, finalized_at, created_at
  FROM surgical_notes
  WHERE surgery_id = $1 AND organization_id = $2
  ORDER BY created_at ASC
`;

export const GET_SURGERY_IN_TX_SELECT_RECOVERY_RECORDS_SQL = `
  SELECT id, surgery_id, status_summary, pain_score_notes, recorded_by_user_id, recorded_at
  FROM recovery_records
  WHERE surgery_id = $1 AND organization_id = $2
  ORDER BY recorded_at ASC
`;

export const GET_SURGERY_IN_TX_SELECT_SURGERY_MATERIAL_USAGES_SQL = `
  SELECT id, surgery_id, warehouse_id, product_variant_id, product_batch_id,
         quantity::text AS quantity, created_at
  FROM surgery_material_usages
  WHERE surgery_id = $1 AND organization_id = $2
  ORDER BY created_at ASC
`;

export const GET_SURGERY_IN_TX_SELECT_CONSENTS_SQL = `
  SELECT COUNT(*)::text AS cnt
  FROM consents
  WHERE organization_id = $1 AND surgery_id = $2 AND status = 'SIGNED'::"ConsentStatus"
`;

export const GET_SURGERY_IN_TX_SELECT_ANESTHESIA_OBSERVATIONS_SQL = `
  SELECT id, anesthesia_record_id, metric_code, numeric_value::text AS numeric_value,
         text_value, unit, observed_at, recorded_by_user_id
  FROM anesthesia_observations
  WHERE organization_id = $1 AND anesthesia_record_id = ANY($2::uuid[])
  ORDER BY observed_at ASC
`;

export const LOCK_MUTABLE_SURGERY_SELECT_SURGERIES_SQL = `
  SELECT status::text AS status, version, pet_id
  FROM surgeries
  WHERE id = $1 AND organization_id = $2 AND branch_id = $3
  FOR UPDATE
`;

export function buildUpdateSurgerySql(setClause: string): string {
  return `
  UPDATE surgeries
  SET ${setClause}
  WHERE id = $1 AND organization_id = $2 AND branch_id = $3
`;
}

export const CHECK_SURGERY_DELETE_DEPENDENCIES_SQL = `
  SELECT
    EXISTS (
      SELECT 1 FROM anesthesia_records WHERE organization_id = $1 AND surgery_id = $2
    ) AS has_anesthesia,
    EXISTS (
      SELECT 1 FROM surgical_notes WHERE organization_id = $1 AND surgery_id = $2
    ) AS has_notes,
    EXISTS (
      SELECT 1 FROM recovery_records WHERE organization_id = $1 AND surgery_id = $2
    ) AS has_recovery,
    EXISTS (
      SELECT 1 FROM surgery_material_usages WHERE organization_id = $1 AND surgery_id = $2
    ) AS has_materials,
    EXISTS (
      SELECT 1 FROM consents WHERE organization_id = $1 AND surgery_id = $2
    ) AS has_consents
`;

export const DELETE_SURGERY_CHECKLISTS_SQL = `DELETE FROM surgery_checklists WHERE organization_id = $1 AND surgery_id = $2`;

export const DELETE_SURGERY_SQL = `DELETE FROM surgeries WHERE organization_id = $1 AND id = $2 AND branch_id = $3`;

export const SET_TEAM_DELETE_SURGERY_TEAM_MEMBERS_SQL = `DELETE FROM surgery_team_members WHERE organization_id = $1 AND surgery_id = $2`;

export const SET_TEAM_INSERT_SURGERY_TEAM_MEMBERS_SQL = `
  INSERT INTO surgery_team_members (id, organization_id, surgery_id, user_id, role_in_surgery, created_at)
  VALUES (gen_random_uuid(), $1, $2, $3, $4, NOW())
  ON CONFLICT (organization_id, surgery_id, user_id, role_in_surgery) DO UPDATE
    SET role_in_surgery = EXCLUDED.role_in_surgery
  RETURNING id, surgery_id, user_id, role_in_surgery, created_at
`;

export const ADD_CHECKLIST_INSERT_SURGERY_CHECKLISTS_SQL = `
  INSERT INTO surgery_checklists (
    id, organization_id, surgery_id, phase, items_json, completed_by_user_id, completed_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4::jsonb, $5, NOW())
  RETURNING id, surgery_id, phase, items_json, completed_by_user_id, completed_at
`;

export const ADD_CHECKLIST_UPDATE_SURGERIES_SQL = `
  UPDATE surgeries
  SET status = 'PREPARATION'::"SurgeryStatus", version = version + 1, updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const START_SURGERY_SELECT_SURGERY_CHECKLISTS_SQL = `
  SELECT COUNT(*)::text AS cnt FROM surgery_checklists
  WHERE organization_id = $1 AND surgery_id = $2 AND phase = 'PRE_OP'
`;

export const START_SURGERY_UPDATE_SURGERIES_SQL = `
  UPDATE surgeries
  SET status = 'IN_PROGRESS'::"SurgeryStatus",
      started_at = COALESCE(started_at, NOW()),
      version = version + 1,
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const ADD_ANESTHESIA_RECORD_INSERT_ANESTHESIA_RECORDS_SQL = `
  INSERT INTO anesthesia_records (
    id, organization_id, surgery_id, clinician_user_id, protocol_summary,
    induction_at, extubation_at, complications, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4,
    $5::timestamptz, $6::timestamptz, $7, NOW(), NOW()
  )
  RETURNING id, surgery_id, clinician_user_id, protocol_summary,
            induction_at, extubation_at, complications, finalized_at, created_at
`;

export const ADD_ANESTHESIA_OBSERVATION_SELECT_ANESTHESIA_RECORDS_SQL = `
  SELECT ar.id, ar.finalized_at, s.status::text AS surgery_status
  FROM anesthesia_records ar
  JOIN surgeries s ON s.id = ar.surgery_id AND s.organization_id = ar.organization_id
  WHERE ar.id = $1 AND ar.organization_id = $2 AND s.branch_id = $3
  FOR UPDATE OF s
`;

export const ADD_ANESTHESIA_OBSERVATION_INSERT_ANESTHESIA_OBSERVATIONS_SQL = `
  INSERT INTO anesthesia_observations (
    id, organization_id, anesthesia_record_id, metric_code,
    numeric_value, text_value, unit, observed_at, recorded_by_user_id
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3,
    $4::numeric(20,6), $5, $6, COALESCE($7::timestamptz, NOW()), $8
  )
  RETURNING id, anesthesia_record_id, metric_code, numeric_value::text AS numeric_value,
            text_value, unit, observed_at, recorded_by_user_id
`;

export const ADD_SURGICAL_NOTE_INSERT_SURGICAL_NOTES_SQL = `
  INSERT INTO surgical_notes (
    id, organization_id, surgery_id, author_user_id,
    findings, procedure_steps, closure_notes, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, NOW(), NOW())
  RETURNING id, surgery_id, author_user_id, findings, procedure_steps,
            closure_notes, finalized_at, created_at
`;

export const RECORD_MATERIAL_USAGE_SELECT_WAREHOUSE_SQL = `
  SELECT id, branch_id
  FROM warehouses
  WHERE id = $1 AND organization_id = $2 AND is_active = true AND deleted_at IS NULL
  LIMIT 1
`;

export const RECORD_MATERIAL_USAGE_SELECT_VARIANT_POLICY_SQL = `
  SELECT pv.id, p.track_batch, p.track_expiry,
         COALESCE(dp.is_controlled_substance, false) AS is_controlled
  FROM product_variants pv
  JOIN products p ON p.id = pv.product_id AND p.organization_id = pv.organization_id
  LEFT JOIN drug_profiles dp
    ON dp.product_id = pv.product_id AND dp.organization_id = pv.organization_id
  WHERE pv.id = $1 AND pv.organization_id = $2 AND pv.deleted_at IS NULL
  LIMIT 1
`;

export const RECORD_MATERIAL_USAGE_SELECT_BATCH_SAFETY_SQL = `
  SELECT id, is_recalled,
         (expires_at IS NOT NULL AND expires_at < CURRENT_DATE) AS is_expired
  FROM product_batches
  WHERE id = $1 AND organization_id = $2 AND warehouse_id = $3 AND product_variant_id = $4
  LIMIT 1
`;

export const RECORD_MATERIAL_USAGE_INSERT_CONTROLLED_LOG_SQL = `
  INSERT INTO controlled_medicine_logs (
    id, organization_id, branch_id, warehouse_id, product_variant_id,
    product_batch_id, action_type, quantity_delta, balance_after,
    reference_type, reference_id, actor_user_id, occurred_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4,
    $5, 'ADMINISTRATION', $6::numeric(20,6), $7::numeric(20,6),
    'SURGERY', $8, $9, NOW()
  )
`;

export const RECORD_MATERIAL_USAGE_INSERT_SURGERY_MATERIAL_USAGES_SQL = `
  INSERT INTO surgery_material_usages (
    id, organization_id, surgery_id, warehouse_id,
    product_variant_id, product_batch_id, quantity, created_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6::numeric(20,6), NOW())
  RETURNING id, surgery_id, warehouse_id, product_variant_id, product_batch_id,
            quantity::text AS quantity, created_at
`;

export const ADD_RECOVERY_RECORD_INSERT_RECOVERY_RECORDS_SQL = `
  INSERT INTO recovery_records (
    id, organization_id, surgery_id, status_summary, pain_score_notes, recorded_by_user_id, recorded_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, NOW())
  RETURNING id, surgery_id, status_summary, pain_score_notes, recorded_by_user_id, recorded_at
`;

export const ADD_RECOVERY_RECORD_UPDATE_SURGERIES_SQL = `
  UPDATE surgeries
  SET status = 'RECOVERY'::"SurgeryStatus", version = version + 1, updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const COMPLETE_SURGERY_UPDATE_SURGERIES_SQL = `
  UPDATE surgeries
  SET status = 'COMPLETED'::"SurgeryStatus",
      completed_at = NOW(),
      version = version + 1,
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const COMPLETE_SURGERY_UPDATE_ANESTHESIA_RECORDS_SQL = `
  UPDATE anesthesia_records
  SET finalized_at = COALESCE(finalized_at, NOW()), updated_at = NOW()
  WHERE organization_id = $1 AND surgery_id = $2
`;

export const COMPLETE_SURGERY_UPDATE_SURGICAL_NOTES_SQL = `
  UPDATE surgical_notes
  SET finalized_at = COALESCE(finalized_at, NOW()), updated_at = NOW()
  WHERE organization_id = $1 AND surgery_id = $2
`;

export const COMPLETE_SURGERY_UPDATE_FILE_ASSETS_SQL = `
  UPDATE file_assets
  SET is_locked_by_finalized_record = true, updated_at = NOW()
  WHERE organization_id = $1 AND owner_resource_type = 'SURGERY' AND owner_resource_id = $2
`;

export const CANCEL_SURGERY_UPDATE_SURGERIES_SQL = `
  UPDATE surgeries
  SET status = 'CANCELLED'::"SurgeryStatus", version = version + 1, updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export function buildListSurgeriesSELECTSurgeriesSql(whereClause: string): string {
  return `SELECT s.id, s.organization_id, s.branch_id, s.pet_id, p.name AS pet_name,
                s.encounter_id, s.admission_id, s.operating_room_id, s.status::text AS status,
                s.procedure_name, s.scheduled_at, s.started_at, s.completed_at, s.notes,
                inv.id AS invoice_id, inv.invoice_number, inv.status::text AS invoice_status,
                s.version, s.created_at, s.updated_at
         FROM surgeries s
         JOIN pets p ON p.id = s.pet_id AND p.organization_id = s.organization_id
         LEFT JOIN invoices inv
           ON inv.id = s.invoice_id
          AND inv.organization_id = s.organization_id
          AND inv.status <> 'VOIDED'::"InvoiceStatus"
         WHERE ${whereClause}
         ORDER BY COALESCE(s.scheduled_at, s.created_at) DESC
         LIMIT 200`;
}
