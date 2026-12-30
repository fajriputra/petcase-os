export function buildListDrugProfilesSql(whereClause: string): string {
  return `
  SELECT dp.id, dp.product_id, p.name AS product_name, p.sku AS product_sku, dp.generic_name,
         dp.active_ingredient, dp.dosage_form, dp.strength_description,
         dp.is_prescription_required, dp.is_controlled_substance,
         dp.controlled_schedule_code, dp.storage_requirements
  FROM drug_profiles dp
  JOIN products p ON p.id = dp.product_id AND p.organization_id = dp.organization_id
  WHERE ${whereClause}
  ORDER BY dp.generic_name ASC
`;
}

export const CREATE_DRUG_PROFILE_SELECT_PRODUCTS_SQL = `SELECT name, sku FROM products WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL LIMIT 1`;

export const CREATE_DRUG_PROFILE_CHECK_EXISTING_SQL = `SELECT id FROM drug_profiles WHERE product_id = $1 AND organization_id = $2 LIMIT 1`;

export const CREATE_DRUG_PROFILE_INSERT_DRUG_PROFILES_SQL = `
  INSERT INTO drug_profiles (
    id, organization_id, product_id, generic_name, active_ingredient, dosage_form,
    strength_description, is_prescription_required, is_controlled_substance,
    controlled_schedule_code, storage_requirements, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, $5,
    $6, $7, $8,
    $9, $10, NOW(), NOW()
  )
  RETURNING id, product_id, generic_name, active_ingredient, dosage_form,
            strength_description, is_prescription_required, is_controlled_substance,
            controlled_schedule_code, storage_requirements
`;

export function buildUpdateDrugProfileSql(setClause: string): string {
  return `
  UPDATE drug_profiles dp
  SET ${setClause}
  FROM products p
  WHERE dp.id = $1
    AND dp.organization_id = $2
    AND p.id = dp.product_id
    AND p.organization_id = dp.organization_id
  RETURNING dp.id, dp.product_id, p.name AS product_name, p.sku AS product_sku,
            dp.generic_name, dp.active_ingredient, dp.dosage_form,
            dp.strength_description, dp.is_prescription_required,
            dp.is_controlled_substance, dp.controlled_schedule_code,
            dp.storage_requirements
`;
}

export const LOCK_DRUG_PROFILE_FOR_DELETE_SQL = `
  SELECT id, product_id, generic_name
  FROM drug_profiles
  WHERE id = $1 AND organization_id = $2
  FOR UPDATE
`;

export const CHECK_DRUG_PROFILE_INTERACTION_USAGE_SQL = `
  SELECT EXISTS (
    SELECT 1
    FROM drug_interaction_rules
    WHERE organization_id = $1
      AND (drug_profile_a_id = $2 OR drug_profile_b_id = $2)
  ) AS has_interactions
`;

export const DELETE_DRUG_PROFILE_SQL = `
  DELETE FROM drug_profiles
  WHERE id = $1 AND organization_id = $2
`;

export function buildListDrugInteractionsSql(whereClause: string): string {
  return `
  SELECT dir.id, dir.drug_profile_a_id, dpa.generic_name AS drug_a_generic_name,
         dir.drug_profile_b_id, dpb.generic_name AS drug_b_generic_name,
         dir.severity::text AS severity, dir.clinical_guidance,
         dir.requires_override, dir.is_active
  FROM drug_interaction_rules dir
  JOIN drug_profiles dpa ON dpa.id = dir.drug_profile_a_id AND dpa.organization_id = dir.organization_id
  JOIN drug_profiles dpb ON dpb.id = dir.drug_profile_b_id AND dpb.organization_id = dir.organization_id
  WHERE ${whereClause}
  ORDER BY dir.created_at DESC
`;
}

export const LIST_MEDICATION_ADMINISTRATIONS_SQL = `
  SELECT ma.id, ma.pet_id, pt.name AS pet_name, ma.prescription_id,
         ma.product_variant_id, pv.name AS variant_name,
         ma.source_warehouse_id, w.name AS warehouse_name,
         ma.dose_quantity::text AS dose_quantity,
         ma.dose_unit, ma.route::text AS route,
         u.full_name AS administered_by_name, ma.administered_at, ma.notes
  FROM medication_administrations ma
  JOIN pets pt ON pt.id = ma.pet_id AND pt.organization_id = ma.organization_id
  JOIN product_variants pv ON pv.id = ma.product_variant_id AND pv.organization_id = ma.organization_id
  JOIN users u ON u.id = ma.administered_by_user_id
  LEFT JOIN warehouses w ON w.id = ma.source_warehouse_id AND w.organization_id = ma.organization_id
  WHERE ma.organization_id = $1 AND ma.branch_id = $2
    AND ($3::uuid IS NULL OR ma.pet_id = $3::uuid)
  ORDER BY ma.administered_at DESC
  LIMIT 100
`;

export const LOAD_MEDICATION_ADMINISTRATION_BY_ID_SQL = `
  SELECT ma.id, ma.pet_id, pt.name AS pet_name, ma.prescription_id,
         ma.product_variant_id, pv.name AS variant_name,
         ma.source_warehouse_id, w.name AS warehouse_name,
         ma.dose_quantity::text AS dose_quantity,
         ma.dose_unit, ma.route::text AS route,
         u.full_name AS administered_by_name, ma.administered_at, ma.notes
  FROM medication_administrations ma
  JOIN pets pt ON pt.id = ma.pet_id AND pt.organization_id = ma.organization_id
  JOIN product_variants pv ON pv.id = ma.product_variant_id AND pv.organization_id = ma.organization_id
  JOIN users u ON u.id = ma.administered_by_user_id
  LEFT JOIN warehouses w ON w.id = ma.source_warehouse_id AND w.organization_id = ma.organization_id
  WHERE ma.id = $1 AND ma.organization_id = $2
  LIMIT 1
`;

export const CHECK_RECENT_DUPLICATE_MAR_SQL = `
  SELECT id, administered_at
  FROM medication_administrations
  WHERE organization_id = $1
    AND branch_id = $2
    AND pet_id = $3
    AND product_variant_id = $4
    AND dose_quantity = $5::numeric(20,6)
    AND administered_at >= NOW() - INTERVAL '5 minutes'
  LIMIT 1
`;

export const CHECK_MAR_DOSE_POS_SQL = `
  SELECT ($1::numeric(20,6) > 0) AS is_pos
`;

export const CHECK_MAR_DOSE_CHANGE_SQL = `
  SELECT ($1::numeric(20,6) > 0) AS is_pos,
         ($1::numeric(20,6) <> $2::numeric(20,6)) AS is_changed
`;

export const CHECK_MAR_STOCK_AVAILABILITY_SQL = `
  SELECT COALESCE(quantity_on_hand - quantity_reserved, 0)::text AS available_qty,
         (COALESCE(quantity_on_hand - quantity_reserved, 0) < $5::numeric(20,6)) AS is_insufficient
  FROM stock_balances
  WHERE organization_id = $1
    AND warehouse_id = $2
    AND product_variant_id = $3
    AND batch_id IS NOT DISTINCT FROM $4
  FOR UPDATE
`;

export const LOCK_MEDICATION_ADMINISTRATION_FOR_UPDATE_SQL = `
  SELECT ma.id, ma.organization_id, ma.branch_id, ma.pet_id, ma.prescription_id,
         ma.product_variant_id, ma.product_batch_id, ma.source_warehouse_id,
         ma.dose_quantity::text AS dose_quantity, ma.dose_unit, ma.route::text AS route,
         ma.administered_by_user_id, ma.administered_at, ma.notes,
         EXISTS (
           SELECT 1 FROM controlled_medicine_logs cml
           WHERE cml.organization_id = ma.organization_id
             AND cml.reference_type = 'MED_ADMIN'
             AND cml.reference_id = ma.id
         ) AS has_controlled_log,
         (
           SELECT cml.warehouse_id
           FROM controlled_medicine_logs cml
           WHERE cml.organization_id = ma.organization_id
             AND cml.reference_type = 'MED_ADMIN'
             AND cml.reference_id = ma.id
           ORDER BY cml.occurred_at DESC
           LIMIT 1
         ) AS controlled_log_warehouse_id,
         COALESCE(dp.is_controlled_substance, false) AS is_controlled
  FROM medication_administrations ma
  LEFT JOIN product_variants pv
    ON pv.id = ma.product_variant_id AND pv.organization_id = ma.organization_id
  LEFT JOIN drug_profiles dp
    ON dp.product_id = pv.product_id AND dp.organization_id = ma.organization_id
  WHERE ma.id = $1 AND ma.organization_id = $2
  FOR UPDATE OF ma
`;

export const SELECT_ACTIVE_PET_BY_ID_SQL = `
  SELECT id
  FROM pets
  WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
  LIMIT 1
`;

export const SELECT_ADMISSION_FOR_MAR_SQL = `
  SELECT id
  FROM admissions
  WHERE id = $1
    AND organization_id = $2
    AND branch_id = $3
    AND pet_id = $4
  LIMIT 1
`;

export const SELECT_PRESCRIPTION_FOR_MAR_SQL = `
  SELECT id
  FROM prescriptions
  WHERE id = $1
    AND organization_id = $2
    AND pet_id = $3
  LIMIT 1
`;

export const SELECT_PRESCRIPTION_ITEM_FOR_MAR_SQL = `
  SELECT pi.id, pi.prescription_id, pi.product_id, pi.product_variant_id
  FROM prescription_items pi
  JOIN prescriptions rx
    ON rx.id = pi.prescription_id AND rx.organization_id = pi.organization_id
  WHERE pi.id = $1
    AND pi.organization_id = $2
    AND rx.pet_id = $3
  LIMIT 1
`;

export const SELECT_CONTROLLED_STOCK_BALANCE_SQL = `
  SELECT COALESCE(SUM(quantity_on_hand), 0)::numeric(20,6)::text AS balance
  FROM stock_balances
  WHERE organization_id = $1
    AND warehouse_id = $2
    AND product_variant_id = $3
    AND ($4::uuid IS NULL OR batch_id = $4::uuid)
`;

export function buildUpdateMedicationAdministrationSql(setClause: string): string {
  return `
  UPDATE medication_administrations
  SET ${setClause}
  WHERE id = $1 AND organization_id = $2
`;
}

export const DELETE_MEDICATION_ADMINISTRATION_SQL = `
  DELETE FROM medication_administrations
  WHERE id = $1 AND organization_id = $2
`;

export const SELECT_PRODUCT_BATCH_WAREHOUSE_SQL = `
  SELECT warehouse_id
  FROM product_batches
  WHERE id = $1 AND organization_id = $2
  LIMIT 1
`;

export const INSERT_CONTROLLED_MED_ADMIN_REVERSAL_LOG_SQL = `
  INSERT INTO controlled_medicine_logs (
    id, organization_id, branch_id, warehouse_id, product_variant_id,
    product_batch_id, action_type, quantity_delta, balance_after,
    reference_type, reference_id, actor_user_id, notes, occurred_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4,
    $5, 'RECEIPT', $6::numeric(20,6), $7::numeric(20,6),
    'MED_ADMIN_REVERSAL', $8, $9, 'Pembalik pembatalan MAR', NOW()
  )
`;

export const CREATE_DRUG_INTERACTION_INSERT_DRUG_INTERACTION_RULES_SQL = `
  INSERT INTO drug_interaction_rules (
    id, organization_id, drug_profile_a_id, drug_profile_b_id,
    severity, clinical_guidance, requires_override, is_active, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3,
    $4::"SeverityLevel", $5, $6, true, NOW(), NOW()
  )
  RETURNING id, drug_profile_a_id, drug_profile_b_id, severity, clinical_guidance, requires_override
`;

export function buildUpdateDrugInteractionSql(setClause: string): string {
  return `
  UPDATE drug_interaction_rules dir
  SET ${setClause}
  FROM drug_profiles dpa, drug_profiles dpb
  WHERE dir.id = $1
    AND dir.organization_id = $2
    AND dpa.id = dir.drug_profile_a_id
    AND dpa.organization_id = dir.organization_id
    AND dpb.id = dir.drug_profile_b_id
    AND dpb.organization_id = dir.organization_id
  RETURNING dir.id, dir.drug_profile_a_id, dpa.generic_name AS drug_a_generic_name,
            dir.drug_profile_b_id, dpb.generic_name AS drug_b_generic_name,
            dir.severity::text AS severity, dir.clinical_guidance,
            dir.requires_override, dir.is_active
`;
}

export const DELETE_DRUG_INTERACTION_SQL = `
  DELETE FROM drug_interaction_rules
  WHERE id = $1 AND organization_id = $2
  RETURNING id, drug_profile_a_id, drug_profile_b_id
`;

export const CREATE_PRESCRIPTION_SELECT_ENCOUNTERS_SQL = `SELECT id, branch_id, status::text AS status FROM encounters WHERE id = $1 AND organization_id = $2 AND pet_id = $3 LIMIT 1`;

export const CREATE_PRESCRIPTION_INSERT_PRESCRIPTIONS_SQL = `
  INSERT INTO prescriptions (
    id, organization_id, branch_id, pet_id, encounter_id, status,
    prescribed_by, expires_at, notes, version, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, 'DRAFT',
    $5, $6::timestamptz, $7, 1, NOW(), NOW()
  )
  RETURNING id
`;

export const CREATE_PRESCRIPTION_INSERT_PRESCRIPTION_ITEMS_SQL = `
  INSERT INTO prescription_items (
    id, organization_id, prescription_id, product_id, product_variant_id,
    unit_of_measure_id, instructions, dosage_notes, quantity_prescribed,
    quantity_dispensed, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4,
    $5, $6, $7, $8::numeric(20,6),
    0, NOW(), NOW()
  )
`;

export const SELECT_EXISTING_PRODUCTS_BY_IDS_SQL = `
  SELECT id
  FROM products
  WHERE organization_id = $1 AND id = ANY($2::uuid[]) AND deleted_at IS NULL
`;

export const SELECT_EXISTING_VARIANTS_BY_IDS_SQL = `
  SELECT id, product_id
  FROM product_variants
  WHERE organization_id = $1 AND id = ANY($2::uuid[]) AND deleted_at IS NULL
`;

export const SELECT_EXISTING_UOMS_BY_IDS_SQL = `
  SELECT id
  FROM units_of_measure
  WHERE organization_id = $1 AND id = ANY($2::uuid[])
`;

export const DELETE_PRESCRIPTION_ITEMS_BY_RX_SQL = `
  DELETE FROM prescription_items
  WHERE organization_id = $1 AND prescription_id = $2
`;

export function buildUpdatePrescriptionSql(setClause: string): string {
  return `
  UPDATE prescriptions
  SET ${setClause}
  WHERE id = $1 AND organization_id = $2
`;
}

export const LOCK_PRESCRIPTION_FOR_DELETE_SQL = `
  SELECT id, branch_id, pet_id, status
  FROM prescriptions
  WHERE id = $1 AND organization_id = $2
  FOR UPDATE
`;

export const CHECK_PRESCRIPTION_USAGE_SQL = `
  SELECT
    EXISTS (
      SELECT 1 FROM dispensings
      WHERE organization_id = $1 AND prescription_id = $2
    ) AS has_dispensings,
    EXISTS (
      SELECT 1 FROM compounding_records
      WHERE organization_id = $1 AND prescription_id = $2
    ) AS has_compounding,
    EXISTS (
      SELECT 1 FROM medication_administrations
      WHERE organization_id = $1 AND prescription_id = $2
    ) AS has_mar
`;

export const DELETE_PRESCRIPTION_SQL = `
  DELETE FROM prescriptions
  WHERE id = $1 AND organization_id = $2
`;

export const AUTHORIZE_PRESCRIPTION_SELECT_PRESCRIPTIONS_SQL = `SELECT branch_id, status, version FROM prescriptions WHERE id = $1 AND organization_id = $2 FOR UPDATE`;

export const AUTHORIZE_PRESCRIPTION_UPDATE_PRESCRIPTIONS_SQL = `
  UPDATE prescriptions
  SET status = 'AUTHORIZED', reviewed_by = $3, authorized_at = NOW(),
      version = version + 1, updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const CANCEL_PRESCRIPTION_UPDATE_PRESCRIPTIONS_SQL = `
  UPDATE prescriptions
  SET status = 'CANCELLED', cancelled_by_user_id = $3, cancel_reason = $4,
      version = version + 1, updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const CREATE_DISPENSING_SELECT_PRESCRIPTIONS_SQL = `SELECT id, branch_id, status FROM prescriptions WHERE id = $1 AND organization_id = $2 LIMIT 1`;

export const CREATE_DISPENSING_SELECT_WAREHOUSES_SQL = `
  SELECT id, branch_id FROM warehouses
  WHERE id = $1 AND organization_id = $2 AND is_active = true AND deleted_at IS NULL LIMIT 1
`;

export const CREATE_DISPENSING_INSERT_DISPENSINGS_SQL = `
  INSERT INTO dispensings (
    id, organization_id, branch_id, warehouse_id, prescription_id,
    status, dispensed_by, version, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, 'DRAFT', $5, 1, NOW(), NOW())
  RETURNING id
`;

export const CREATE_DISPENSING_INSERT_DISPENSING_ITEMS_SQL = `
  INSERT INTO dispensing_items (
    id, organization_id, dispensing_id, prescription_item_id,
    product_variant_id, product_batch_id, quantity, created_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6::numeric(20,6), NOW())
`;

export const CONFIRM_DISPENSING_SELECT_DISPENSINGS_SQL = `
  SELECT id, branch_id, warehouse_id, prescription_id, status, version
  FROM dispensings WHERE id = $1 AND organization_id = $2 FOR UPDATE
`;

export const CONFIRM_DISPENSING_SELECT_PRESCRIPTIONS_SQL = `
  SELECT id, status, (expires_at IS NOT NULL AND expires_at < NOW()) AS is_expired
  FROM prescriptions WHERE id = $1 AND organization_id = $2 FOR UPDATE
`;

export const CONFIRM_DISPENSING_SELECT_DISPENSING_ITEMS_SQL = `
  SELECT id, prescription_item_id, product_variant_id, product_batch_id, quantity::text
  FROM dispensing_items
  WHERE organization_id = $1 AND dispensing_id = $2
  ORDER BY prescription_item_id ASC
`;

export const CONFIRM_DISPENSING_SELECT_PRESCRIPTION_ITEMS_SQL = `
  SELECT id,
         ((quantity_dispensed + $4::numeric(20,6)) > quantity_prescribed) AS over_dispense
  FROM prescription_items
  WHERE id = $1 AND prescription_id = $2 AND organization_id = $3
  FOR UPDATE
`;

export const SELECT_PRESCRIPTION_ITEMS_FOR_VALIDATION_SQL = `
  SELECT id, product_id, product_variant_id
  FROM prescription_items
  WHERE organization_id = $1 AND prescription_id = $2
`;

export const SELECT_VARIANT_POLICY_SQL = `
  SELECT pv.id, pv.product_id, p.track_batch, p.track_expiry,
         COALESCE(dp.is_controlled_substance, false) AS is_controlled
  FROM product_variants pv
  JOIN products p ON p.id = pv.product_id AND p.organization_id = pv.organization_id
  LEFT JOIN drug_profiles dp
    ON dp.product_id = pv.product_id AND dp.organization_id = pv.organization_id
  WHERE pv.organization_id = $1 AND pv.id = ANY($2::uuid[]) AND pv.deleted_at IS NULL
`;

export const SELECT_AGGREGATED_DISPENSING_QTY_SQL = `
  SELECT prescription_item_id,
         SUM(quantity)::numeric(20,6)::text AS total_quantity
  FROM dispensing_items
  WHERE organization_id = $1 AND dispensing_id = $2
  GROUP BY prescription_item_id
  ORDER BY prescription_item_id ASC
`;

export const SELECT_PRODUCT_BATCH_FOR_CLINICAL_USE_SQL = `
  SELECT id, warehouse_id, product_variant_id, is_recalled,
         (expires_at IS NOT NULL AND expires_at < CURRENT_DATE) AS is_expired
  FROM product_batches
  WHERE id = $1 AND organization_id = $2
  LIMIT 1
`;

export const INSERT_CONTROLLED_MED_ADMIN_LOG_SQL = `
  INSERT INTO controlled_medicine_logs (
    id, organization_id, branch_id, warehouse_id, product_variant_id,
    product_batch_id, action_type, quantity_delta, balance_after,
    reference_type, reference_id, actor_user_id, occurred_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4,
    $5, 'ADMINISTRATION', $6::numeric(20,6), $7::numeric(20,6),
    'MED_ADMIN', $8, $9, NOW()
  )
`;

export const CONFIRM_DISPENSING_SELECT_PRODUCT_BATCHES_SQL = `
  SELECT is_recalled,
         (expires_at IS NOT NULL AND expires_at < CURRENT_DATE) AS is_expired
  FROM product_batches
  WHERE id = $1 AND organization_id = $2 AND warehouse_id = $3 AND product_variant_id = $4
  LIMIT 1
`;

export const CONFIRM_DISPENSING_UPDATE_PRESCRIPTION_ITEMS_SQL = `
  UPDATE prescription_items
  SET quantity_dispensed = quantity_dispensed + $4::numeric(20,6), updated_at = NOW()
  WHERE id = $1 AND prescription_id = $2 AND organization_id = $3
`;

export const CONFIRM_DISPENSING_SELECT_PRODUCT_VARIANTS_SQL = `
  SELECT COALESCE(dp.is_controlled_substance, false) AS is_controlled
  FROM product_variants pv
  LEFT JOIN drug_profiles dp
    ON dp.product_id = pv.product_id AND dp.organization_id = pv.organization_id
  WHERE pv.id = $1 AND pv.organization_id = $2
  LIMIT 1
`;

export const CONFIRM_DISPENSING_INSERT_CONTROLLED_MEDICINE_LOGS_SQL = `
  INSERT INTO controlled_medicine_logs (
    id, organization_id, branch_id, warehouse_id, product_variant_id,
    product_batch_id, action_type, quantity_delta, balance_after,
    reference_type, reference_id, actor_user_id, occurred_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4,
    $5, 'DISPENSING', $6::numeric(20,6), $7::numeric(20,6),
    'DISPENSING', $8, $9, NOW()
  )
`;

export const CONFIRM_DISPENSING_SELECT_PRESCRIPTION_ITEMS_2_SQL = `
  SELECT COUNT(*)::text AS rem
  FROM prescription_items
  WHERE organization_id = $1 AND prescription_id = $2
    AND quantity_dispensed < quantity_prescribed
`;

export const CONFIRM_DISPENSING_UPDATE_PRESCRIPTIONS_SQL = `
  UPDATE prescriptions
  SET status = $3::"PrescriptionStatus", version = version + 1, updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const CONFIRM_DISPENSING_UPDATE_DISPENSINGS_SQL = `
  UPDATE dispensings
  SET status = 'CONFIRMED', confirmed_at = NOW(), version = version + 1, updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const RECORD_MEDICATION_ADMINISTRATION_INSERT_MEDICATION_ADMINISTRATIONS_SQL = `
  INSERT INTO medication_administrations (
    id, organization_id, branch_id, pet_id, admission_id,
    prescription_id, prescription_item_id, product_variant_id, product_batch_id,
    source_warehouse_id, dose_quantity, dose_unit, route, administered_by_user_id,
    administered_at, notes, created_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4,
    $5, $6, $7, $8,
    $9, $10::numeric(20,6), $11, $12::"AdministrationRoute", $13,
    NOW(), $14, NOW()
  )
  RETURNING id, administered_at
`;

export const LIST_CONTROLLED_LOGS_SELECT_CONTROLLED_MEDICINE_LOGS_SQL = `
  SELECT l.id, l.branch_id, l.warehouse_id, l.product_variant_id, pv.name AS variant_name,
         l.product_batch_id, pb.batch_number, l.action_type, l.quantity_delta::text,
         l.balance_after::text, l.reference_type, l.reference_id, l.actor_user_id,
         l.witness_name, l.notes, l.occurred_at
  FROM controlled_medicine_logs l
  JOIN product_variants pv ON pv.id = l.product_variant_id AND pv.organization_id = l.organization_id
  LEFT JOIN product_batches pb ON pb.id = l.product_batch_id AND pb.organization_id = l.organization_id
  WHERE l.organization_id = $1 AND l.branch_id = $2
  ORDER BY l.occurred_at DESC
  LIMIT 200
`;

export function buildListRecallsSql(whereClause: string): string {
  return `
  SELECT mr.id, mr.product_variant_id, pv.name AS variant_name, mr.product_batch_id,
         mr.batch_number, mr.recall_reason, mr.authority_ref, mr.issued_at, mr.resolved_at
  FROM medication_recalls mr
  JOIN product_variants pv ON pv.id = mr.product_variant_id AND pv.organization_id = mr.organization_id
  WHERE ${whereClause}
  ORDER BY mr.issued_at DESC
`;
}

export const CREATE_RECALL_SELECT_PRODUCT_VARIANTS_SQL = `SELECT name FROM product_variants WHERE id = $1 AND organization_id = $2 LIMIT 1`;

export const CREATE_RECALL_UPDATE_PRODUCT_BATCHES_SQL = `
  UPDATE product_batches
  SET is_recalled = true, updated_at = NOW()
  WHERE organization_id = $1
    AND product_variant_id = $2
    AND (id = $3 OR batch_number = $4)
`;

export const CREATE_RECALL_INSERT_MEDICATION_RECALLS_SQL = `
  INSERT INTO medication_recalls (
    id, organization_id, product_variant_id, product_batch_id, batch_number,
    recall_reason, authority_ref, issued_at, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, NOW(), NOW(), NOW())
  RETURNING id, issued_at
`;

export const LOAD_PRESCRIPTION_IN_TX_SELECT_PRESCRIPTIONS_SQL = `
  SELECT rx.id, rx.organization_id, rx.branch_id, rx.pet_id, p.name AS pet_name,
         rx.encounter_id, rx.status, rx.prescribed_by, rx.reviewed_by,
         rx.authorized_at, rx.expires_at, rx.notes, rx.version, rx.created_at
  FROM prescriptions rx
  JOIN pets p ON p.id = rx.pet_id AND p.organization_id = rx.organization_id
  WHERE rx.id = $1 AND rx.organization_id = $2
  LIMIT 1
`;

export const LOAD_PRESCRIPTION_IN_TX_SELECT_PRESCRIPTION_ITEMS_SQL = `
  SELECT pi.id, pi.product_id, pr.name AS product_name, pi.product_variant_id,
         pi.instructions, pi.dosage_notes, pi.quantity_prescribed::text,
         pi.quantity_dispensed::text
  FROM prescription_items pi
  JOIN products pr ON pr.id = pi.product_id AND pr.organization_id = pi.organization_id
  WHERE pi.organization_id = $1 AND pi.prescription_id = $2
  ORDER BY pi.created_at ASC
`;

export const LOAD_DISPENSING_IN_TX_SELECT_DISPENSINGS_SQL = `
  SELECT id, organization_id, branch_id, warehouse_id, prescription_id,
         status, dispensed_by, confirmed_at, version, created_at
  FROM dispensings WHERE id = $1 AND organization_id = $2 LIMIT 1
`;

export const LOAD_DISPENSING_IN_TX_SELECT_DISPENSING_ITEMS_SQL = `
  SELECT di.id, di.prescription_item_id, di.product_variant_id, pv.sku AS variant_sku,
         pv.name AS variant_name, di.product_batch_id, pb.batch_number, di.quantity::text
  FROM dispensing_items di
  JOIN product_variants pv ON pv.id = di.product_variant_id AND pv.organization_id = di.organization_id
  LEFT JOIN product_batches pb ON pb.id = di.product_batch_id AND pb.organization_id = di.organization_id
  WHERE di.organization_id = $1 AND di.dispensing_id = $2
`;

export function buildListCompoundingFormulasSql(whereClause: string): string {
  return `
  SELECT id, organization_id, code, name, dosage_form, strength_label,
         ingredients_json, beyond_use_days, instructions, is_active,
         created_at, updated_at
  FROM compounding_formulas
  WHERE ${whereClause}
  ORDER BY code ASC
`;
}

export const INSERT_COMPOUNDING_FORMULA_SQL = `
  INSERT INTO compounding_formulas (
    id, organization_id, code, name, dosage_form, strength_label,
    ingredients_json, beyond_use_days, instructions, is_active,
    created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, $5,
    $6::jsonb, $7, $8, true,
    NOW(), NOW()
  )
  RETURNING id, organization_id, code, name, dosage_form, strength_label,
            ingredients_json, beyond_use_days, instructions, is_active,
            created_at, updated_at
`;

export const CHECK_COMPOUNDING_FORMULA_NAME_EXISTS_SQL = `
  SELECT id
  FROM compounding_formulas
  WHERE organization_id = $1 AND LOWER(TRIM(name)) = LOWER(TRIM($2))
  LIMIT 1
`;

export const CHECK_COMPOUNDING_FORMULA_CODE_EXISTS_SQL = `
  SELECT id
  FROM compounding_formulas
  WHERE organization_id = $1 AND LOWER(TRIM(code)) = LOWER(TRIM($2))
  LIMIT 1
`;

export const CHECK_COMPOUNDING_FORMULA_NAME_EXISTS_EXCL_SQL = `
  SELECT id
  FROM compounding_formulas
  WHERE organization_id = $1 AND LOWER(TRIM(name)) = LOWER(TRIM($2)) AND id <> $3
  LIMIT 1
`;

export const CHECK_COMPOUNDING_FORMULA_CODE_EXISTS_EXCL_SQL = `
  SELECT id
  FROM compounding_formulas
  WHERE organization_id = $1 AND LOWER(TRIM(code)) = LOWER(TRIM($2)) AND id <> $3
  LIMIT 1
`;

export const SELECT_COMPOUNDING_FORMULA_BY_ID_SQL = `
  SELECT id, code, name, beyond_use_days, is_active
  FROM compounding_formulas
  WHERE id = $1 AND organization_id = $2
  LIMIT 1
  FOR SHARE
`;

export function buildUpdateCompoundingFormulaSql(setClause: string): string {
  return `
  UPDATE compounding_formulas
  SET ${setClause}
  WHERE id = $1 AND organization_id = $2
  RETURNING id, organization_id, code, name, dosage_form, strength_label,
            ingredients_json, beyond_use_days, instructions, is_active,
            created_at, updated_at
`;
}

export const LOCK_COMPOUNDING_FORMULA_FOR_DELETE_SQL = `
  SELECT id, code, name
  FROM compounding_formulas
  WHERE id = $1 AND organization_id = $2
  FOR UPDATE
`;

export const CHECK_COMPOUNDING_FORMULA_USAGE_SQL = `
  SELECT EXISTS (
    SELECT 1
    FROM compounding_records
    WHERE organization_id = $1 AND formula_id = $2
  ) AS has_records
`;

export const DELETE_COMPOUNDING_FORMULA_SQL = `
  DELETE FROM compounding_formulas
  WHERE id = $1 AND organization_id = $2
`;

export const INSERT_COMPOUNDING_RECORD_SQL = `
  INSERT INTO compounding_records (
    id, organization_id, branch_id, formula_id, pet_id, prescription_id,
    batch_code, prepared_quantity, unit_label, beyond_use_date,
    prepared_by_user_id, verified_by_user_id, notes, created_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, $5,
    $6, $7::numeric(20,4), $8, (CURRENT_DATE + ($9::int * INTERVAL '1 day'))::date,
    $10, $11, $12, NOW()
  )
  RETURNING id, organization_id, branch_id, formula_id, pet_id, prescription_id,
            batch_code, prepared_quantity::text, unit_label, beyond_use_date,
            prepared_by_user_id, verified_by_user_id, notes, created_at
`;

export const CREATE_COMPOUNDING_RECORD_SELECT_RECORDS_SQL = `SELECT ($1::numeric(20,4) > 0) AS is_pos`;

export const CREATE_COMPOUNDING_RECORD_SELECT_PETS_SQL = `SELECT name FROM pets WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL LIMIT 1`;

export const CREATE_COMPOUNDING_RECORD_SELECT_PRESCRIPTIONS_SQL = `SELECT id FROM prescriptions WHERE id = $1 AND organization_id = $2 LIMIT 1`;

export const CHECK_ACTIVE_ORG_MEMBERSHIP_SQL = `
  SELECT 1 AS ok
  FROM memberships
  WHERE organization_id = $1
    AND user_id = $2
    AND status = 'ACTIVE'::"MembershipStatus"
  LIMIT 1
`;

export const LOCK_COMPOUNDING_RECORD_SQL = `
  SELECT id, organization_id, branch_id, formula_id, pet_id, prescription_id,
         batch_code, prepared_quantity::text, unit_label, beyond_use_date,
         prepared_by_user_id, verified_by_user_id, notes, created_at
  FROM compounding_records
  WHERE id = $1 AND organization_id = $2
  FOR UPDATE
`;

export function buildUpdateCompoundingRecordSql(setClause: string): string {
  return `
  UPDATE compounding_records
  SET ${setClause}
  WHERE id = $1 AND organization_id = $2
`;
}

export const LOAD_COMPOUNDING_RECORD_BY_ID_SQL = `
  SELECT cr.id, cr.organization_id, cr.branch_id, cr.formula_id,
         cf.code AS formula_code, cf.name AS formula_name,
         cr.pet_id, p.name AS pet_name, cr.prescription_id,
         cr.batch_code, cr.prepared_quantity::text, cr.unit_label,
         cr.beyond_use_date, cr.prepared_by_user_id, cr.verified_by_user_id,
         cr.notes, cr.created_at
  FROM compounding_records cr
  JOIN compounding_formulas cf
    ON cf.id = cr.formula_id AND cf.organization_id = cr.organization_id
  LEFT JOIN pets p
    ON p.id = cr.pet_id AND p.organization_id = cr.organization_id
  WHERE cr.id = $1 AND cr.organization_id = $2
  LIMIT 1
`;

export const DELETE_COMPOUNDING_RECORD_SQL = `
  DELETE FROM compounding_records
  WHERE id = $1 AND organization_id = $2
`;

export function buildListPrescriptionsSELECTPrescriptionsSql(whereClause: string): string {
  return `SELECT id FROM prescriptions WHERE ${whereClause} ORDER BY created_at DESC LIMIT 100`;
}

export function buildListFefoBatchesSELECTProductBatchesSql(whereClause: string): string {
  return `SELECT pb.id, pb.id AS batch_id, pb.warehouse_id, w.name AS warehouse_name,
                pb.product_variant_id, pv.sku AS variant_sku, pv.name AS variant_name,
                pb.batch_number, pb.expires_at, pb.is_recalled, sb.quantity_on_hand::text
         FROM product_batches pb
         JOIN stock_balances sb
           ON sb.organization_id = pb.organization_id
          AND sb.warehouse_id = pb.warehouse_id
          AND sb.product_variant_id = pb.product_variant_id
          AND sb.batch_id = pb.id
         JOIN warehouses w ON w.id = pb.warehouse_id AND w.organization_id = pb.organization_id
         JOIN product_variants pv ON pv.id = pb.product_variant_id AND pv.organization_id = pb.organization_id
         WHERE ${whereClause}
         ORDER BY pb.expires_at ASC NULLS LAST, pb.created_at ASC
         LIMIT 200`;
}

export function buildListCompoundingRecordsSELECTCompoundingRecordsSql(
  whereClause: string,
): string {
  return `SELECT cr.id, cr.organization_id, cr.branch_id, cr.formula_id,
                cf.code AS formula_code, cf.name AS formula_name,
                cr.pet_id, p.name AS pet_name, cr.prescription_id,
                cr.batch_code, cr.prepared_quantity::text, cr.unit_label,
                cr.beyond_use_date, cr.prepared_by_user_id, cr.verified_by_user_id,
                cr.notes, cr.created_at
         FROM compounding_records cr
         JOIN compounding_formulas cf
           ON cf.id = cr.formula_id AND cf.organization_id = cr.organization_id
         LEFT JOIN pets p
           ON p.id = cr.pet_id AND p.organization_id = cr.organization_id
         WHERE ${whereClause}
         ORDER BY cr.created_at DESC
         LIMIT 200`;
}
