export const FIND_ENCOUNTER_STATUS_SQL = `
  SELECT status, branch_id FROM encounters WHERE id = $1 AND organization_id = $2 LIMIT 1`;

export const CHECK_MEMBERSHIP_BRANCH_PERMISSIONS_SQL = `
  SELECT DISTINCT p.code
  FROM membership_roles mr
  JOIN role_permissions rp
    ON rp.role_id = mr.role_id AND rp.organization_id = mr.organization_id
  JOIN permissions p ON p.id = rp.permission_id
  WHERE mr.organization_id = $1
    AND mr.membership_id = $2
    AND (mr.branch_id IS NULL OR mr.branch_id = $3)
    AND p.code = ANY($4::text[])
  LIMIT 1`;

export const FIND_BRANCH_ACTIVE_SQL = `
  SELECT id FROM branches WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL LIMIT 1`;

export const GENERATE_UUID_SQL = `SELECT gen_random_uuid() AS id`;

export const INSERT_FILE_ASSET_SQL = `
  INSERT INTO file_assets (
    id, organization_id, branch_id, storage_provider, bucket, object_key,
    original_file_name, declared_mime_type, size_bytes,
    owner_resource_type, owner_resource_id, upload_status,
    is_locked_by_finalized_record, is_shared_with_customer, uploaded_by_user_id,
    created_at, updated_at
  )
  VALUES (
    $1, $2, $3, $4, $5, $6,
    $7, $8, $9,
    $10, $11, 'PENDING',
    false, $12, $13,
    NOW(), NOW()
  )`;

export const FIND_FILE_FOR_CONFIRM_SQL = `
  SELECT id, organization_id, branch_id, object_key, original_file_name,
         declared_mime_type, size_bytes::text, owner_resource_type, owner_resource_id,
         upload_status, is_locked_by_finalized_record, is_shared_with_customer,
         confirmed_at, created_at
  FROM file_assets
  WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
  LIMIT 1`;

export const REJECT_FILE_ASSET_SQL = `
  UPDATE file_assets
  SET upload_status = 'REJECTED', verified_mime_type = NULL, updated_at = NOW()
  WHERE id = $1 AND organization_id = $2`;

export const CONFIRM_FILE_ASSET_SQL = `
  UPDATE file_assets
  SET upload_status = 'READY',
      verified_mime_type = $3,
      size_bytes = $4,
      confirmed_at = NOW(),
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
  RETURNING id, organization_id, branch_id, original_file_name,
            declared_mime_type, verified_mime_type, size_bytes::text,
            owner_resource_type, owner_resource_id, upload_status,
            is_locked_by_finalized_record, is_shared_with_customer,
            confirmed_at, created_at`;

export const FIND_FILE_FOR_DOWNLOAD_SQL = `
  SELECT id, branch_id, object_key, original_file_name, declared_mime_type,
         verified_mime_type, owner_resource_type, owner_resource_id, upload_status
  FROM file_assets
  WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
  LIMIT 1`;

export const INSERT_FILE_MEDICAL_ACCESS_SQL = `
  INSERT INTO medical_access_logs (
    id, organization_id, branch_id, actor_user_id, pet_id,
    resource_type, resource_id, file_asset_id, access_action,
    correlation_id, ip_address, accessed_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, NULL,
    'MEDICAL_FILE', $4, $5, 'DOWNLOAD_SIGNED_URL',
    $6, $7, NOW()
  )`;

export const FIND_FILE_FOR_DELETE_SQL = `
  SELECT id, branch_id, is_locked_by_finalized_record
  FROM file_assets
  WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
  LIMIT 1`;

export const SOFT_DELETE_FILE_ASSET_SQL = `
  UPDATE file_assets
  SET upload_status = 'DELETED', deleted_at = NOW(), updated_at = NOW()
  WHERE id = $1 AND organization_id = $2`;

export const FIND_READY_FILE_OWNED_SQL = `
  SELECT id, upload_status, verified_mime_type, declared_mime_type,
         owner_resource_type, owner_resource_id
  FROM file_assets
  WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
  LIMIT 1`;
