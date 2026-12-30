export const CREATE_SELECT_CUSTOMERS_SQL = `SELECT id FROM customers WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL LIMIT 1`;

export const CREATE_SELECT_SPECIES_SQL = `SELECT id FROM species WHERE id = $1 AND is_active = true LIMIT 1`;

export const CREATE_SELECT_BREEDS_SQL = `SELECT id FROM breeds WHERE id = $1 AND species_id = $2 AND is_active = true LIMIT 1`;

export const CREATE_INSERT_PETS_SQL = `
  INSERT INTO pets (
    id, organization_id, species_id, breed_id, name, gender,
    is_neutered, birth_date, microchip_no, color, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, $5::"PetGender",
    $6, $7::date, $8, $9, NOW(), NOW()
  )
  RETURNING id
`;

export const CREATE_INSERT_PET_OWNERS_SQL = `
  INSERT INTO pet_owners (
    id, organization_id, pet_id, customer_id, relationship, is_primary,
    valid_from, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, 'OWNER', true, NOW(), NOW(), NOW())
`;

export const GET_BY_ID_SELECT_PETS_SQL = `
  SELECT p.id, p.organization_id, p.species_id, s.code AS species_code, s.name AS species_name,
         p.breed_id, b.name AS breed_name, p.name, p.gender, p.is_neutered,
         p.birth_date, p.microchip_no, p.color, p.deceased_at, p.created_at, p.updated_at
  FROM pets p
  JOIN species s ON s.id = p.species_id
  LEFT JOIN breeds b ON b.id = p.breed_id
  WHERE p.id = $1 AND p.organization_id = $2 AND p.deleted_at IS NULL
  LIMIT 1
`;

export const GET_BY_ID_SELECT_PET_OWNERS_SQL = `
  SELECT po.id, po.customer_id, c.code AS customer_code, c.full_name AS customer_name,
         c.phone AS customer_phone, po.relationship, po.is_primary,
         po.valid_from, po.valid_until, po.transfer_reason
  FROM pet_owners po
  JOIN customers c ON c.id = po.customer_id AND c.organization_id = po.organization_id
  WHERE po.organization_id = $1 AND po.pet_id = $2
  ORDER BY po.valid_until NULLS FIRST, po.is_primary DESC, po.valid_from DESC
`;

export const GET_BY_ID_SELECT_PET_ALLERGIES_SQL = `
  SELECT id, allergen_name, allergen_category, reaction, severity, provenance,
         verified_by_user_id, verified_at, is_active, notes, created_at
  FROM pet_allergies
  WHERE organization_id = $1 AND pet_id = $2
  ORDER BY is_active DESC, created_at DESC
`;

export const GET_BY_ID_SELECT_PET_CONDITIONS_SQL = `
  SELECT id, name, is_chronic, status, onset_date, resolved_date,
         provenance, verified_by_user_id, notes, created_at
  FROM pet_conditions
  WHERE organization_id = $1 AND pet_id = $2
  ORDER BY status ASC, created_at DESC
`;

export const GET_BY_ID_SELECT_PET_WEIGHT_RECORDS_SQL = `
  SELECT pw.id, pw.encounter_id, pw.weight_kg::text, pw.provenance,
         pw.recorded_by_user_id, u.full_name AS recorded_by_name, pw.measured_at
  FROM pet_weight_records pw
  LEFT JOIN users u ON u.id = pw.recorded_by_user_id
  WHERE pw.organization_id = $1 AND pw.pet_id = $2
  ORDER BY pw.measured_at DESC
  LIMIT 1
`;

export const GET_BY_ID_SELECT_PET_IDENTIFICATIONS_SQL = `
  SELECT id, type, identifier, issued_by, issued_at, created_at
  FROM pet_identifications
  WHERE organization_id = $1 AND pet_id = $2
  ORDER BY created_at DESC
`;

export const GET_BY_ID_SELECT_PET_PHOTOS_SQL = `
  SELECT id, file_asset_id, is_primary, caption, created_at
  FROM pet_photos
  WHERE organization_id = $1 AND pet_id = $2
  ORDER BY is_primary DESC, created_at DESC
`;

export const SOFT_DELETE_UPDATE_PETS_SQL = `
  UPDATE pets SET deleted_at = NOW(), updated_at = NOW()
  WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
  RETURNING id
`;

export const ADD_OWNER_SELECT_CUSTOMERS_SQL = `
  SELECT id, code, full_name, phone
  FROM customers
  WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
  LIMIT 1
`;

export const ADD_OWNER_UPDATE_PET_OWNERS_SQL = `
  UPDATE pet_owners
  SET valid_until = GREATEST(valid_from, COALESCE($3::timestamptz, NOW())),
      transfer_reason = COALESCE($4, transfer_reason),
      updated_at = NOW()
  WHERE organization_id = $1
    AND pet_id = $2
    AND is_primary = true
    AND valid_until IS NULL
`;

export const ADD_OWNER_INSERT_PET_OWNERS_SQL = `
  INSERT INTO pet_owners (
    id, organization_id, pet_id, customer_id, relationship, is_primary,
    valid_from, transfer_reason, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, COALESCE($6::timestamptz, NOW()), $7, NOW(), NOW())
  RETURNING id, relationship, is_primary, valid_from, valid_until, transfer_reason
`;

export const UPDATE_OWNER_SELECT_PET_OWNERS_SQL = `
  SELECT id, customer_id, is_primary, valid_until
  FROM pet_owners
  WHERE id = $1 AND pet_id = $2 AND organization_id = $3
  FOR UPDATE
`;

export const UPDATE_OWNER_UPDATE_PET_OWNERS_SQL = `
  UPDATE pet_owners
  SET valid_until = NOW(), updated_at = NOW()
  WHERE organization_id = $1 AND pet_id = $2 AND is_primary = true
    AND valid_until IS NULL AND id <> $3
`;

export const UPDATE_OWNER_SELECT_CUSTOMERS_SQL = `SELECT code, full_name, phone FROM customers WHERE id = $1 AND organization_id = $2 LIMIT 1`;

export const CREATE_ALLERGY_INSERT_PET_ALLERGIES_SQL = `
  INSERT INTO pet_allergies (
    id, organization_id, pet_id, allergen_name, allergen_category, reaction,
    severity, provenance, verified_by_user_id, verified_at, is_active, notes,
    created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, $5,
    $6::"SeverityLevel", $7::"DataProvenance", $8, $9, true, $10,
    NOW(), NOW()
  )
  RETURNING id, allergen_name, allergen_category, reaction, severity, provenance,
            verified_by_user_id, verified_at, is_active, notes, created_at
`;

export const CREATE_CONDITION_INSERT_PET_CONDITIONS_SQL = `
  INSERT INTO pet_conditions (
    id, organization_id, pet_id, name, is_chronic, status,
    onset_date, resolved_date, provenance, verified_by_user_id, notes,
    created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, $5,
    $6::date, $7::date, $8::"DataProvenance", $9, $10,
    NOW(), NOW()
  )
  RETURNING id, name, is_chronic, status, onset_date, resolved_date,
            provenance, verified_by_user_id, notes, created_at
`;

export const LIST_WEIGHTS_SELECT_PET_WEIGHT_RECORDS_SQL = `
  SELECT pw.id, pw.encounter_id, pw.weight_kg::text, pw.provenance,
         pw.recorded_by_user_id, u.full_name AS recorded_by_name, pw.measured_at
  FROM pet_weight_records pw
  LEFT JOIN users u ON u.id = pw.recorded_by_user_id
  WHERE pw.organization_id = $1 AND pw.pet_id = $2
  ORDER BY pw.measured_at DESC
  LIMIT 100
`;

export const CREATE_WEIGHT_INSERT_PET_WEIGHT_RECORDS_SQL = `
  INSERT INTO pet_weight_records (
    id, organization_id, pet_id, encounter_id, weight_kg,
    provenance, recorded_by_user_id, measured_at, created_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4::numeric(10,4),
    $5::"DataProvenance", $6, COALESCE($7::timestamptz, NOW()), NOW()
  )
  RETURNING id, encounter_id, weight_kg::text, provenance, recorded_by_user_id, measured_at
`;

export const CREATE_IDENTIFICATION_INSERT_PET_IDENTIFICATIONS_SQL = `
  INSERT INTO pet_identifications (
    id, organization_id, pet_id, type, identifier, issued_by, issued_at,
    created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6::date, NOW(), NOW())
  RETURNING id, type, identifier, issued_by, issued_at, created_at
`;

export const LINK_PHOTO_UPDATE_PET_PHOTOS_SQL = `
  UPDATE pet_photos SET is_primary = false
  WHERE organization_id = $1 AND pet_id = $2 AND is_primary = true
`;

export const SELECT_FILE_ASSET_LOCK_STATUS_SQL = `
  SELECT is_locked_by_finalized_record
  FROM file_assets
  WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
  LIMIT 1
`;

export const LINK_PHOTO_INSERT_PET_PHOTOS_SQL = `
  INSERT INTO pet_photos (
    id, organization_id, pet_id, file_asset_id, is_primary, caption, created_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, NOW())
  ON CONFLICT (organization_id, pet_id, file_asset_id)
  DO UPDATE SET is_primary = EXCLUDED.is_primary, caption = EXCLUDED.caption
  RETURNING id, file_asset_id, is_primary, caption, created_at
`;

export const GET_TIMELINE_SELECT_APPOINTMENTS_SQL = `
  SELECT a.id, a.branch_id, b.name AS branch_name, a.starts_at, a.status, a.reason
  FROM appointments a
  LEFT JOIN branches b ON b.id = a.branch_id AND b.organization_id = a.organization_id
  WHERE a.organization_id = $1 AND a.pet_id = $2
  ORDER BY a.starts_at DESC LIMIT $3
`;

export const GET_TIMELINE_SELECT_ENCOUNTERS_SQL = `
  SELECT e.id, e.branch_id, b.name AS branch_name, e.occurred_at, e.status, e.chief_complaint
  FROM encounters e
  LEFT JOIN branches b ON b.id = e.branch_id AND b.organization_id = e.organization_id
  WHERE e.organization_id = $1 AND e.pet_id = $2
  ORDER BY e.occurred_at DESC LIMIT $3
`;

export const GET_TIMELINE_SELECT_VACCINATION_RECORDS_SQL = `
  SELECT v.id, v.branch_id, b.name AS branch_name, v.administered_at, v.vaccine_name, v.dose_description
  FROM vaccination_records v
  LEFT JOIN branches b ON b.id = v.branch_id AND b.organization_id = v.organization_id
  WHERE v.organization_id = $1 AND v.pet_id = $2
  ORDER BY v.administered_at DESC LIMIT $3
`;

export const GET_TIMELINE_SELECT_ADMISSIONS_SQL = `
  SELECT ad.id, ad.branch_id, b.name AS branch_name, ad.admitted_at, ad.status, ad.reason
  FROM admissions ad
  LEFT JOIN branches b ON b.id = ad.branch_id AND b.organization_id = ad.organization_id
  WHERE ad.organization_id = $1 AND ad.pet_id = $2
  ORDER BY ad.admitted_at DESC LIMIT $3
`;

export const GET_TIMELINE_SELECT_SURGERIES_SQL = `
  SELECT sg.id, sg.branch_id, b.name AS branch_name, sg.created_at, sg.status, sg.procedure_name
  FROM surgeries sg
  LEFT JOIN branches b ON b.id = sg.branch_id AND b.organization_id = sg.organization_id
  WHERE sg.organization_id = $1 AND sg.pet_id = $2
  ORDER BY sg.created_at DESC LIMIT $3
`;

export const GET_TIMELINE_SELECT_GROOMING_BOOKINGS_SQL = `
  SELECT g.id, g.branch_id, b.name AS branch_name, g.scheduled_starts_at, g.status, g.intake_condition_note
  FROM grooming_bookings g
  LEFT JOIN branches b ON b.id = g.branch_id AND b.organization_id = g.organization_id
  WHERE g.organization_id = $1 AND g.pet_id = $2
  ORDER BY g.scheduled_starts_at DESC LIMIT $3
`;

export const LIST_VACCINATIONS_SELECT_VACCINATION_RECORDS_SQL = `
  SELECT v.id, v.branch_id, b.name AS branch_name, v.encounter_id, v.vaccine_name,
         v.manufacturer, v.batch_number, v.dose_description, v.administered_at, v.next_due_date,
         v.administered_by_user_id, u.full_name AS administered_by_name, v.provenance, v.notes
  FROM vaccination_records v
  LEFT JOIN branches b ON b.id = v.branch_id AND b.organization_id = v.organization_id
  LEFT JOIN users u ON u.id = v.administered_by_user_id
  WHERE v.organization_id = $1 AND v.pet_id = $2
  ORDER BY v.administered_at DESC
`;

export const ASSERT_PET_EXISTS_IN_TX_SELECT_PETS_SQL = `SELECT id FROM pets WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL LIMIT 1`;

export function buildCountPetsSql(whereClause: string): string {
  return `SELECT COUNT(*)::int AS total
         FROM pets p
         LEFT JOIN pet_owners po_prim
           ON po_prim.organization_id = p.organization_id
          AND po_prim.pet_id = p.id
          AND po_prim.is_primary = true
          AND po_prim.valid_until IS NULL
         LEFT JOIN customers c_prim
           ON c_prim.id = po_prim.customer_id AND c_prim.organization_id = p.organization_id
         WHERE ${whereClause}`;
}

export function buildListSELECTPetAllergiesSql(
  whereClause: string,
  limitParamIdx: number,
  offsetParamIdx?: number,
): string {
  const offsetSql = offsetParamIdx ? ` OFFSET $${offsetParamIdx}` : '';
  return `SELECT p.id, p.organization_id, p.species_id, s.code AS species_code, s.name AS species_name,
                p.breed_id, b.name AS breed_name, p.name, p.gender, p.is_neutered,
                p.birth_date, p.microchip_no, p.color, p.deceased_at, p.created_at, p.updated_at,
                c_prim.id AS primary_customer_id, c_prim.code AS primary_customer_code,
                c_prim.full_name AS primary_customer_name, c_prim.phone AS primary_customer_phone,
                (SELECT COUNT(*)::text FROM pet_allergies pa
                 WHERE pa.organization_id = p.organization_id AND pa.pet_id = p.id AND pa.is_active = true) AS active_allergy_count,
                (SELECT pw.weight_kg::text FROM pet_weight_records pw
                 WHERE pw.organization_id = p.organization_id AND pw.pet_id = p.id
                 ORDER BY pw.measured_at DESC LIMIT 1) AS latest_weight_kg,
                (SELECT pp.file_asset_id FROM pet_photos pp
                 WHERE pp.organization_id = p.organization_id AND pp.pet_id = p.id
                 ORDER BY pp.is_primary DESC, pp.created_at DESC LIMIT 1) AS primary_photo_file_asset_id
         FROM pets p
         JOIN species s ON s.id = p.species_id
         LEFT JOIN breeds b ON b.id = p.breed_id
         LEFT JOIN pet_owners po_prim
           ON po_prim.organization_id = p.organization_id
          AND po_prim.pet_id = p.id
          AND po_prim.is_primary = true
          AND po_prim.valid_until IS NULL
         LEFT JOIN customers c_prim
           ON c_prim.id = po_prim.customer_id AND c_prim.organization_id = p.organization_id
         WHERE ${whereClause}
         ORDER BY p.created_at DESC, p.id DESC
         LIMIT $${limitParamIdx}${offsetSql}`;
}

export function buildUpdateUPDATEPetsSql(setClause: string): string {
  return `UPDATE pets SET ${setClause} WHERE id = $1 AND organization_id = $2`;
}

export function buildUpdateOwnerUPDATEPetOwnersSql(setClause: string): string {
  return `UPDATE pet_owners
         SET ${setClause}
         WHERE id = $1 AND pet_id = $2 AND organization_id = $3
         RETURNING id, customer_id, relationship, is_primary, valid_from, valid_until, transfer_reason`;
}

export function buildUpdateAllergyUPDATEPetAllergiesSql(setClause: string): string {
  return `UPDATE pet_allergies
         SET ${setClause}
         WHERE id = $1 AND pet_id = $2 AND organization_id = $3
         RETURNING id, allergen_name, allergen_category, reaction, severity, provenance,
                   verified_by_user_id, verified_at, is_active, notes, created_at`;
}

export function buildUpdateConditionUPDATEPetConditionsSql(setClause: string): string {
  return `UPDATE pet_conditions
         SET ${setClause}
         WHERE id = $1 AND pet_id = $2 AND organization_id = $3
         RETURNING id, name, is_chronic, status, onset_date, resolved_date,
                   provenance, verified_by_user_id, notes, created_at`;
}
