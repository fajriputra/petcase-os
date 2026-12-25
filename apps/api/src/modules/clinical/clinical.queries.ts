export const CREATE_ENCOUNTER_SELECT_PETS_SQL = `SELECT id FROM pets WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL LIMIT 1`;

export const CREATE_ENCOUNTER_SELECT_APPOINTMENTS_SQL = `SELECT id, branch_id FROM appointments WHERE id = $1 AND organization_id = $2 LIMIT 1`;

export const CREATE_ENCOUNTER_INSERT_ENCOUNTERS_SQL = `
  INSERT INTO encounters (
    id, organization_id, branch_id, pet_id, appointment_id, admission_id,
    status, occurred_at, chief_complaint, author_user_id, attending_user_id,
    version, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, $5,
    'DRAFT', COALESCE($6::timestamptz, NOW()), $7, $8, $8,
    1, NOW(), NOW()
  )
  RETURNING id
`;

export const ADD_OBSERVATION_INSERT_OBSERVATIONS_SQL = `
  INSERT INTO observations (
    id, organization_id, encounter_id, observation_type_id, code, display_name,
    value, value_text, unit, provenance, observed_at, recorded_by, created_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, $5,
    $6::numeric(20,6), $7, $8, $9::"DataProvenance", COALESCE($10::timestamptz, NOW()), $11, NOW()
  )
  RETURNING id, observation_type_id, code, display_name, value::text, value_text,
            unit, provenance, observed_at, recorded_by
`;

export const ADD_DIAGNOSIS_SELECT_DIAGNOSIS_CATALOG_SQL = `
  SELECT id, code, display_name
  FROM diagnosis_catalog
  WHERE id = $1 AND (organization_id IS NULL OR organization_id = $2) AND is_active = true
  LIMIT 1
`;

export const ADD_DIAGNOSIS_INSERT_ENCOUNTER_DIAGNOSES_SQL = `
  INSERT INTO encounter_diagnoses (
    id, organization_id, encounter_id, diagnosis_id, certainty, is_primary, notes,
    created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4::"DiagnosisCertainty", $5, $6, NOW(), NOW())
  RETURNING id, certainty, is_primary, notes, created_at
`;

export const CREATE_TREATMENT_PLAN_INSERT_TREATMENT_PLANS_SQL = `
  INSERT INTO treatment_plans (
    id, organization_id, encounter_id, title, status, notes, estimated_total,
    currency_code, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, 'DRAFT', $4, 0, $5, NOW(), NOW())
  RETURNING id, title, status, notes, currency_code, created_at
`;

export const CREATE_TREATMENT_PLAN_INSERT_TREATMENT_PLAN_ITEMS_SQL = `
  INSERT INTO treatment_plan_items (
    id, organization_id, treatment_plan_id, procedure_id, description,
    quantity, estimated_price, status, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4,
    $5::numeric(20,6), $6::numeric(20,4), 'PLANNED', NOW(), NOW()
  )
  RETURNING id, procedure_id, description, quantity::text, estimated_price::text, status
`;

export const CREATE_TREATMENT_PLAN_UPDATE_TREATMENT_PLANS_SQL = `
  UPDATE treatment_plans
  SET estimated_total = COALESCE((
        SELECT SUM(quantity * estimated_price)::numeric(20,4)
        FROM treatment_plan_items
        WHERE organization_id = $1 AND treatment_plan_id = $2
      ), 0),
      updated_at = NOW()
  WHERE id = $2 AND organization_id = $1
  RETURNING estimated_total::text
`;

export const ADD_PROCEDURE_EXECUTION_INSERT_PROCEDURE_EXECUTIONS_SQL = `
  INSERT INTO procedure_executions (
    id, organization_id, encounter_id, procedure_id, code, name, notes,
    performed_at, performed_by, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, $5, $6,
    COALESCE($7::timestamptz, NOW()), $8, NOW(), NOW()
  )
  RETURNING id, procedure_id, code, name, notes, performed_at, performed_by, created_at
`;

export const SUBMIT_REVIEW_UPDATE_ENCOUNTERS_SQL = `
  UPDATE encounters
  SET status = 'PENDING_REVIEW', version = version + 1, updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const FINALIZE_ENCOUNTER_UPDATE_ENCOUNTERS_SQL = `
  UPDATE encounters
  SET status = 'FINALIZED',
      finalized_at = NOW(),
      finalized_by_user_id = $3,
      finalization_note = $4,
      attestation_confirmed = true,
      version = version + 1,
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const FINALIZE_ENCOUNTER_UPDATE_FILE_ASSETS_SQL = `
  UPDATE file_assets
  SET is_locked_by_finalized_record = true, updated_at = NOW()
  WHERE organization_id = $1
    AND owner_resource_type = 'ENCOUNTER'
    AND owner_resource_id = $2
    AND deleted_at IS NULL
`;

export const VOID_ENCOUNTER_SELECT_ENCOUNTERS_SQL = `
  SELECT id, branch_id, status, version
  FROM encounters
  WHERE id = $1 AND organization_id = $2
  FOR UPDATE
`;

export const VOID_ENCOUNTER_UPDATE_ENCOUNTERS_SQL = `
  UPDATE encounters
  SET status = 'VOIDED', voided_at = NOW(), voided_by_user_id = $3,
      void_reason = $4, version = version + 1, updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const ADD_AMENDMENT_SELECT_ENCOUNTERS_SQL = `
  SELECT id, branch_id, pet_id, status, subjective, objective, assessment, plan
  FROM encounters
  WHERE id = $1 AND organization_id = $2
  FOR UPDATE
`;

export const ADD_AMENDMENT_INSERT_MEDICAL_AMENDMENTS_SQL = `
  INSERT INTO medical_amendments (
    id, organization_id, encounter_id, amendment_type, target_section,
    target_record_id, previous_value_snapshot, amended_content, reason,
    author_user_id, created_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3::"AmendmentType", $4,
    $5, $6::jsonb, $7, $8,
    $9, NOW()
  )
  RETURNING id, amendment_type, target_section, target_record_id,
            previous_value_snapshot, amended_content, reason, author_user_id, created_at
`;

export const ADD_AMENDMENT_UPDATE_ENCOUNTERS_SQL = `
  UPDATE encounters
  SET status = 'AMENDED', version = version + 1, updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const CREATE_VACCINATION_INSERT_VACCINATION_RECORDS_SQL = `
  INSERT INTO vaccination_records (
    id, organization_id, branch_id, pet_id, encounter_id,
    product_variant_id, product_batch_id, vaccine_name, manufacturer,
    batch_number, dose_description, administered_at, next_due_date,
    administered_by_user_id, provenance, notes, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4,
    $5, $6, $7, $8,
    $9, $10, COALESCE($11::timestamptz, NOW()), $12::date,
    $13, $14::"DataProvenance", $15, NOW(), NOW()
  )
  RETURNING id, organization_id, branch_id, pet_id, encounter_id, vaccine_name,
            manufacturer, batch_number, dose_description, administered_at,
            next_due_date, provenance, notes
`;

export const CREATE_CONSENT_INSERT_CONSENTS_SQL = `
  INSERT INTO consents (
    id, organization_id, branch_id, pet_id, customer_id,
    encounter_id, surgery_id, admission_id, title, rendered_content,
    status, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4,
    $5, $6, $7, $8, $9,
    'PENDING', NOW(), NOW()
  )
  RETURNING id
`;

export const GET_CONSENT_BY_ID_SELECT_CONSENTS_SQL = `
  SELECT id, organization_id, branch_id, pet_id, customer_id,
         encounter_id, surgery_id, admission_id, title, rendered_content,
         status, signed_at, created_at
  FROM consents
  WHERE id = $1 AND organization_id = $2
  LIMIT 1
`;

export const GET_CONSENT_BY_ID_SELECT_CONSENT_SIGNATURES_SQL = `
  SELECT id, signer_name, signer_role, signature_method, signature_hash, signed_at
  FROM consent_signatures
  WHERE organization_id = $1 AND consent_id = $2
  ORDER BY signed_at ASC
`;

export const SIGN_CONSENT_SELECT_CONSENTS_SQL = `SELECT id, branch_id, status FROM consents WHERE id = $1 AND organization_id = $2 FOR UPDATE`;

export const SIGN_CONSENT_INSERT_CONSENT_SIGNATURES_SQL = `
  INSERT INTO consent_signatures (
    id, organization_id, consent_id, signer_name, signer_role,
    signature_method, signature_hash, ip_address, signed_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, NOW())
`;

export const SIGN_CONSENT_UPDATE_CONSENTS_SQL = `
  UPDATE consents
  SET status = 'SIGNED', signed_at = COALESCE(signed_at, NOW()), updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const CREATE_REFERRAL_INSERT_REFERRALS_SQL = `
  INSERT INTO referrals (
    id, organization_id, branch_id, pet_id, encounter_id,
    referred_to_name, referred_to_clinic, reason, clinical_summary,
    status, author_user_id, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4,
    $5, $6, $7, $8,
    'ISSUED', $9, NOW(), NOW()
  )
  RETURNING id, organization_id, branch_id, pet_id, encounter_id,
            referred_to_name, referred_to_clinic, reason, clinical_summary,
            status, author_user_id, created_at
`;

export const GET_REFERRAL_BY_ID_SELECT_REFERRALS_SQL = `
  SELECT id, organization_id, branch_id, pet_id, encounter_id,
         referred_to_name, referred_to_clinic, reason, clinical_summary,
         status, author_user_id, created_at
  FROM referrals WHERE id = $1 AND organization_id = $2 LIMIT 1
`;

export const CREATE_DISCHARGE_SUMMARY_INSERT_DISCHARGE_SUMMARIES_SQL = `
  INSERT INTO discharge_summaries (
    id, organization_id, branch_id, pet_id, encounter_id, admission_id,
    diagnosis_summary, home_care_instructions, medication_summary, follow_up_date,
    author_user_id, finalized_at, is_shared_with_customer, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, $5,
    $6, $7, $8, $9::date,
    $10, NOW(), $11, NOW(), NOW()
  )
  RETURNING id, organization_id, branch_id, pet_id, encounter_id, admission_id,
            diagnosis_summary, home_care_instructions, medication_summary, follow_up_date,
            author_user_id, finalized_at, is_shared_with_customer, created_at
`;

export const GET_DISCHARGE_SUMMARY_BY_ID_SELECT_DISCHARGE_SUMMARIES_SQL = `
  SELECT id, organization_id, branch_id, pet_id, encounter_id, admission_id,
         diagnosis_summary, home_care_instructions, medication_summary, follow_up_date,
         author_user_id, finalized_at, is_shared_with_customer, created_at
  FROM discharge_summaries WHERE id = $1 AND organization_id = $2 LIMIT 1
`;

export const LOCK_MUTABLE_ENCOUNTER_IN_TX_SELECT_ENCOUNTERS_SQL = `
  SELECT id, branch_id, pet_id, status, version
  FROM encounters
  WHERE id = $1 AND organization_id = $2
  FOR UPDATE
`;

export const LOAD_ENCOUNTER_DETAIL_IN_TX_SELECT_ENCOUNTERS_SQL = `
  SELECT e.id, e.organization_id, e.branch_id, b.name AS branch_name,
         e.pet_id, p.name AS pet_name, s.name AS species_name,
         c.full_name AS owner_name, e.appointment_id, e.admission_id,
         e.status, e.occurred_at, e.chief_complaint, e.subjective, e.objective,
         e.assessment, e.plan, e.author_user_id, u.full_name AS author_name,
         e.finalized_at, e.finalized_by_user_id, e.finalization_note,
         e.attestation_confirmed, e.voided_at, e.void_reason,
         e.is_shared_with_customer, e.version, e.created_at, e.updated_at
  FROM encounters e
  JOIN pets p ON p.id = e.pet_id AND p.organization_id = e.organization_id
  JOIN species s ON s.id = p.species_id
  LEFT JOIN branches b ON b.id = e.branch_id AND b.organization_id = e.organization_id
  LEFT JOIN users u ON u.id = e.author_user_id
  LEFT JOIN pet_owners po
    ON po.organization_id = p.organization_id AND po.pet_id = p.id
   AND po.is_primary = true AND po.valid_until IS NULL
  LEFT JOIN customers c ON c.id = po.customer_id AND c.organization_id = p.organization_id
  WHERE e.id = $1 AND e.organization_id = $2
  LIMIT 1
`;

export const LOAD_ENCOUNTER_DETAIL_IN_TX_SELECT_OBSERVATIONS_SQL = `
  SELECT id, observation_type_id, code, display_name, value::text, value_text,
         unit, provenance, observed_at, recorded_by
  FROM observations
  WHERE organization_id = $1 AND encounter_id = $2
  ORDER BY observed_at ASC
`;

export const LOAD_ENCOUNTER_DETAIL_IN_TX_SELECT_ENCOUNTER_DIAGNOSES_SQL = `
  SELECT ed.id, ed.diagnosis_id, dc.code, dc.display_name, ed.certainty,
         ed.is_primary, ed.notes, ed.created_at
  FROM encounter_diagnoses ed
  JOIN diagnosis_catalog dc ON dc.id = ed.diagnosis_id
  WHERE ed.organization_id = $1 AND ed.encounter_id = $2
  ORDER BY ed.is_primary DESC, ed.created_at ASC
`;

export const LOAD_ENCOUNTER_DETAIL_IN_TX_SELECT_TREATMENT_PLANS_SQL = `
  SELECT id, title, status, notes, estimated_total::text, currency_code, created_at
  FROM treatment_plans
  WHERE organization_id = $1 AND encounter_id = $2
  ORDER BY created_at ASC
`;

export const LOAD_ENCOUNTER_DETAIL_IN_TX_SELECT_TREATMENT_PLAN_ITEMS_SQL = `
  SELECT id, procedure_id, description, quantity::text, estimated_price::text, status
  FROM treatment_plan_items
  WHERE organization_id = $1 AND treatment_plan_id = $2
  ORDER BY created_at ASC
`;

export const LOAD_ENCOUNTER_DETAIL_IN_TX_SELECT_PROCEDURE_EXECUTIONS_SQL = `
  SELECT id, procedure_id, code, name, notes, performed_at, performed_by, created_at
  FROM procedure_executions
  WHERE organization_id = $1 AND encounter_id = $2
  ORDER BY created_at ASC
`;

export const LOAD_ENCOUNTER_DETAIL_IN_TX_SELECT_MEDICAL_AMENDMENTS_SQL = `
  SELECT ma.id, ma.amendment_type, ma.target_section, ma.target_record_id,
         ma.previous_value_snapshot, ma.amended_content, ma.reason,
         ma.author_user_id, u.full_name AS author_name, ma.created_at
  FROM medical_amendments ma
  LEFT JOIN users u ON u.id = ma.author_user_id
  WHERE ma.organization_id = $1 AND ma.encounter_id = $2
  ORDER BY ma.created_at ASC
`;

export const LOAD_ENCOUNTER_DETAIL_IN_TX_SELECT_FILE_ASSETS_SQL = `
  SELECT id, original_file_name, declared_mime_type, upload_status,
         is_locked_by_finalized_record, created_at
  FROM file_assets
  WHERE organization_id = $1
    AND owner_resource_type = 'ENCOUNTER'
    AND owner_resource_id = $2
    AND deleted_at IS NULL
  ORDER BY created_at ASC
`;

export function buildCountEncountersSql(whereClause: string): string {
  return `SELECT COUNT(*)::int AS total
         FROM encounters e
         JOIN pets p ON p.id = e.pet_id AND p.organization_id = e.organization_id
         LEFT JOIN users u ON u.id = e.author_user_id
         LEFT JOIN pet_owners po
           ON po.organization_id = p.organization_id AND po.pet_id = p.id
          AND po.is_primary = true AND po.valid_until IS NULL
         LEFT JOIN customers c ON c.id = po.customer_id AND c.organization_id = p.organization_id
         WHERE ${whereClause}`;
}

export function buildListEncountersSELECTEncountersSql(
  whereClause: string,
  limitClause = 'LIMIT 100',
): string {
  return `SELECT e.id, e.organization_id, e.branch_id, b.name AS branch_name,
                e.pet_id, p.name AS pet_name, s.name AS species_name,
                c.full_name AS owner_name, e.appointment_id, e.admission_id,
                e.status, e.occurred_at, e.chief_complaint, e.author_user_id,
                u.full_name AS author_name, e.finalized_at, e.finalized_by_user_id,
                e.attestation_confirmed, e.voided_at, e.void_reason,
                e.is_shared_with_customer, e.version, e.created_at, e.updated_at
         FROM encounters e
         JOIN pets p ON p.id = e.pet_id AND p.organization_id = e.organization_id
         JOIN species s ON s.id = p.species_id
         LEFT JOIN branches b ON b.id = e.branch_id AND b.organization_id = e.organization_id
         LEFT JOIN users u ON u.id = e.author_user_id
         LEFT JOIN pet_owners po
           ON po.organization_id = p.organization_id AND po.pet_id = p.id
          AND po.is_primary = true AND po.valid_until IS NULL
         LEFT JOIN customers c ON c.id = po.customer_id AND c.organization_id = p.organization_id
         WHERE ${whereClause}
         ORDER BY e.occurred_at DESC
         ${limitClause}`;
}

export function buildUpdateDraftUPDATEEncountersSql(setClause: string): string {
  return `UPDATE encounters SET ${setClause} WHERE id = $1 AND organization_id = $2`;
}

export function buildUpdateTreatmentPlanUPDATETreatmentPlansSql(setClause: string): string {
  return `UPDATE treatment_plans
         SET ${setClause}
         WHERE id = $1 AND encounter_id = $2 AND organization_id = $3
         RETURNING id, status, notes`;
}
