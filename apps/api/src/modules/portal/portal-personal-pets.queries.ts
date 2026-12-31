export const PERSONAL_PETS_LIST_BY_OWNER_SQL = `
  SELECT up.id, up.owner_user_id, up.name, up.species_code, up.species_label,
         up.breed_name, up.gender, up.is_neutered, up.birth_date, up.color,
         up.microchip_no, up.photo_url, up.allergies_note, up.temperament_note,
         up.latest_weight_kg::text AS latest_weight_kg, up.latest_weight_measured_at,
         up.created_at, up.updated_at,
         (SELECT COUNT(*)::int FROM user_pet_weight_logs wl WHERE wl.user_pet_id = up.id) AS weight_logs_count,
         (SELECT COUNT(*)::int FROM user_pet_vaccine_logs vl WHERE vl.user_pet_id = up.id) AS vaccine_logs_count
  FROM user_pets up
  WHERE up.owner_user_id = $1::uuid AND up.deleted_at IS NULL
  ORDER BY up.created_at DESC
`;

export const PERSONAL_PETS_SELECT_BY_ID_SQL = `
  SELECT up.id, up.owner_user_id, up.name, up.species_code, up.species_label,
         up.breed_name, up.gender, up.is_neutered, up.birth_date, up.color,
         up.microchip_no, up.photo_url, up.allergies_note, up.temperament_note,
         up.latest_weight_kg::text AS latest_weight_kg, up.latest_weight_measured_at,
         up.created_at, up.updated_at,
         (SELECT COUNT(*)::int FROM user_pet_weight_logs wl WHERE wl.user_pet_id = up.id) AS weight_logs_count,
         (SELECT COUNT(*)::int FROM user_pet_vaccine_logs vl WHERE vl.user_pet_id = up.id) AS vaccine_logs_count
  FROM user_pets up
  WHERE up.id = $1::uuid AND up.owner_user_id = $2::uuid AND up.deleted_at IS NULL
  LIMIT 1
`;

export const PERSONAL_PETS_LOCK_BY_ID_SQL = `
  SELECT id, owner_user_id
  FROM user_pets
  WHERE id = $1::uuid AND owner_user_id = $2::uuid AND deleted_at IS NULL
  FOR UPDATE
`;

export const PERSONAL_PETS_INSERT_SQL = `
  INSERT INTO user_pets (
    id, owner_user_id, name, species_code, species_label, breed_name,
    gender, is_neutered, birth_date, color, microchip_no, photo_url,
    allergies_note, temperament_note, latest_weight_kg, latest_weight_measured_at,
    created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1::uuid, $2, $3, $4, $5,
    $6, $7, $8::date, $9, $10, $11,
    $12, $13, $14::numeric(6,2), $15::timestamptz,
    NOW(), NOW()
  )
  RETURNING id, owner_user_id, name, species_code, species_label,
            breed_name, gender, is_neutered, birth_date, color,
            microchip_no, photo_url, allergies_note, temperament_note,
            latest_weight_kg::text AS latest_weight_kg, latest_weight_measured_at,
            created_at, updated_at
`;

export const PERSONAL_PETS_SOFT_DELETE_SQL = `
  UPDATE user_pets
  SET deleted_at = NOW(), updated_at = NOW()
  WHERE id = $1::uuid AND owner_user_id = $2::uuid AND deleted_at IS NULL
  RETURNING id
`;

export function buildUpdatePersonalPetSql(setClause: string): string {
  return `
    UPDATE user_pets
    SET ${setClause}
    WHERE id = $1::uuid AND owner_user_id = $2::uuid AND deleted_at IS NULL
    RETURNING id, owner_user_id, name, species_code, species_label,
              breed_name, gender, is_neutered, birth_date, color,
              microchip_no, photo_url, allergies_note, temperament_note,
              latest_weight_kg::text AS latest_weight_kg, latest_weight_measured_at,
              created_at, updated_at
  `;
}

export const PERSONAL_PET_WEIGHT_INSERT_SQL = `
  INSERT INTO user_pet_weight_logs (
    id, user_pet_id, owner_user_id, weight_kg, measured_at, note, created_at
  )
  VALUES (
    gen_random_uuid(), $1::uuid, $2::uuid, $3::numeric(6,2), COALESCE($4::timestamptz, NOW()), $5, NOW()
  )
  RETURNING id, user_pet_id, owner_user_id, weight_kg::text AS weight_kg, measured_at, note, created_at
`;

export const PERSONAL_PET_WEIGHT_DELETE_SQL = `
  DELETE FROM user_pet_weight_logs
  WHERE id = $1::uuid AND user_pet_id = $2::uuid AND owner_user_id = $3::uuid
  RETURNING id
`;

export const PERSONAL_PET_WEIGHT_SELECT_LATEST_SQL = `
  SELECT weight_kg::text AS weight_kg, measured_at
  FROM user_pet_weight_logs
  WHERE user_pet_id = $1::uuid
  ORDER BY measured_at DESC, created_at DESC
  LIMIT 1
`;

export const PERSONAL_PET_WEIGHT_LIST_SQL = `
  SELECT id, user_pet_id, owner_user_id, weight_kg::text AS weight_kg, measured_at, note, created_at
  FROM user_pet_weight_logs
  WHERE user_pet_id = $1::uuid AND owner_user_id = $2::uuid
  ORDER BY measured_at DESC, created_at DESC
  LIMIT 100
`;

export const PERSONAL_PET_UPDATE_LATEST_WEIGHT_SQL = `
  UPDATE user_pets
  SET latest_weight_kg = $2::numeric(6,2),
      latest_weight_measured_at = $3::timestamptz,
      updated_at = NOW()
  WHERE id = $1::uuid
`;

export const PERSONAL_PET_VACCINE_INSERT_SQL = `
  INSERT INTO user_pet_vaccine_logs (
    id, user_pet_id, owner_user_id, record_kind, vaccine_name,
    administered_at, next_due_date, clinic_or_vet_note, book_photo_url, notes,
    created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1::uuid, $2::uuid, $3, $4,
    $5::date, $6::date, $7, $8, $9,
    NOW(), NOW()
  )
  RETURNING id, user_pet_id, owner_user_id, record_kind, vaccine_name,
            administered_at, next_due_date, clinic_or_vet_note, book_photo_url, notes,
            created_at, updated_at
`;

export const PERSONAL_PET_VACCINE_DELETE_SQL = `
  DELETE FROM user_pet_vaccine_logs
  WHERE id = $1::uuid AND user_pet_id = $2::uuid AND owner_user_id = $3::uuid
  RETURNING id
`;

export const PERSONAL_PET_VACCINE_LIST_SQL = `
  SELECT id, user_pet_id, owner_user_id, record_kind, vaccine_name,
         administered_at, next_due_date, clinic_or_vet_note, book_photo_url, notes,
         created_at, updated_at
  FROM user_pet_vaccine_logs
  WHERE user_pet_id = $1::uuid AND owner_user_id = $2::uuid
  ORDER BY administered_at DESC, created_at DESC
  LIMIT 150
`;

export const PERSONAL_PET_SELECT_CLINIC_PETS_BY_USER_PETS_SQL = `
  SELECT DISTINCT ON (p.id)
         p.id AS clinic_pet_id, p.user_pet_id, p.organization_id, po.customer_id,
         p.name AS clinic_pet_name, s.code AS species_code, s.name AS species_name,
         b.name AS breed_name, p.microchip_no
  FROM pet_owners po
  JOIN pets p ON p.id = po.pet_id AND p.organization_id = po.organization_id
  JOIN species s ON s.id = p.species_id
  LEFT JOIN breeds b ON b.id = p.breed_id
  WHERE po.organization_id = $1::uuid
    AND po.customer_id = ANY($2::uuid[])
    AND po.valid_until IS NULL
    AND p.deleted_at IS NULL
    AND p.user_pet_id = ANY($3::uuid[])
  ORDER BY p.id, po.is_primary DESC
`;

export const PERSONAL_PET_SELECT_UNLINKED_CLINIC_PETS_SQL = `
  SELECT DISTINCT ON (p.id)
         p.id AS clinic_pet_id, p.organization_id, po.customer_id,
         p.name AS clinic_pet_name, s.code AS species_code, s.name AS species_name,
         b.name AS breed_name, p.microchip_no
  FROM pet_owners po
  JOIN pets p ON p.id = po.pet_id AND p.organization_id = po.organization_id
  JOIN species s ON s.id = p.species_id
  LEFT JOIN breeds b ON b.id = p.breed_id
  WHERE po.organization_id = $1::uuid
    AND po.customer_id = ANY($2::uuid[])
    AND po.valid_until IS NULL
    AND p.deleted_at IS NULL
    AND p.user_pet_id IS NULL
  ORDER BY p.id, po.is_primary DESC, p.name ASC
`;

export const PERSONAL_PET_CHECK_CLINIC_PET_OWNERSHIP_FOR_LINK_SQL = `
  SELECT p.id, p.user_pet_id
  FROM pet_owners po
  JOIN pets p ON p.id = po.pet_id AND p.organization_id = po.organization_id
  WHERE po.organization_id = $1::uuid
    AND po.customer_id = ANY($2::uuid[])
    AND po.pet_id = $3::uuid
    AND po.valid_until IS NULL
    AND p.deleted_at IS NULL
  LIMIT 1
  FOR UPDATE OF p
`;

export const PERSONAL_PET_SET_CLINIC_PET_USER_PET_SQL = `
  UPDATE pets
  SET user_pet_id = $3::uuid, updated_at = NOW()
  WHERE organization_id = $1::uuid AND id = $2::uuid AND deleted_at IS NULL
  RETURNING id
`;

export const PERSONAL_PET_UNLINK_CLINIC_PET_SQL = `
  UPDATE pets p
  SET user_pet_id = NULL, updated_at = NOW()
  WHERE p.organization_id = $1::uuid
    AND p.id = $2::uuid
    AND p.user_pet_id = $3::uuid
    AND p.deleted_at IS NULL
    AND EXISTS (
      SELECT 1
      FROM pet_owners po
      WHERE po.organization_id = p.organization_id
        AND po.pet_id = p.id
        AND po.customer_id = ANY($4::uuid[])
        AND po.valid_until IS NULL
    )
  RETURNING p.id
`;
