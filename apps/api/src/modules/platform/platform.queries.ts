export const LIST_ORGS_BASIC_SQL = `
  SELECT id, name, slug FROM organizations WHERE deleted_at IS NULL ORDER BY created_at DESC`;

export const LIST_ORG_IDS_SQL = `
  SELECT id FROM organizations WHERE deleted_at IS NULL`;

export const FIND_ORG_BASIC_SQL = `
  SELECT id, name, slug FROM organizations WHERE id = $1 AND deleted_at IS NULL LIMIT 1`;

export const FIND_ORG_DIAGNOSTICS_PROFILE_SQL = `
  SELECT id, name, slug, status, business_type, timezone, currency_code, created_at
  FROM organizations
  WHERE id = $1 AND deleted_at IS NULL
  LIMIT 1`;

export const LIST_OPERATOR_GRANTS_IN_ORG_SQL = `
  SELECT id, operator_user_id, organization_id, scope, reason, ticket_ref,
         starts_at, expires_at, revoked_at, created_at
  FROM platform_admin_access_grants
  WHERE organization_id = $1 AND operator_user_id = $2
  ORDER BY created_at DESC
  LIMIT 100`;

export const INSERT_PLATFORM_GRANT_SQL = `
  INSERT INTO platform_admin_access_grants (
    id, operator_user_id, organization_id, scope, reason, ticket_ref,
    starts_at, expires_at, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3::"PlatformAccessScope", $4, $5,
    NOW(), NOW() + ($6 || ' hours')::interval, NOW(), NOW()
  )
  RETURNING id, starts_at, expires_at, created_at`;

export const REVOKE_PLATFORM_GRANT_SQL = `
  UPDATE platform_admin_access_grants
  SET revoked_at = COALESCE(revoked_at, NOW()), updated_at = NOW()
  WHERE id = $1 AND organization_id = $2 AND operator_user_id = $3
  RETURNING id`;

export const FIND_ACTIVE_PLATFORM_GRANT_SQL = `
  SELECT id, scope
  FROM platform_admin_access_grants
  WHERE operator_user_id = $1 AND organization_id = $2
    AND revoked_at IS NULL AND expires_at > NOW()
  ORDER BY created_at DESC
  LIMIT 1`;

export const COUNT_ORG_ACTIVE_BRANCHES_SQL = `
  SELECT count(*)::text AS count FROM branches
  WHERE organization_id = $1 AND deleted_at IS NULL AND is_active = true`;

export const COUNT_ORG_ACTIVE_MEMBERSHIPS_SQL = `
  SELECT count(*)::text AS count FROM memberships
  WHERE organization_id = $1 AND status = 'ACTIVE'`;

export const COUNT_ORG_READY_FILES_SQL = `
  SELECT count(*)::text AS count FROM file_assets
  WHERE organization_id = $1 AND upload_status = 'READY' AND deleted_at IS NULL`;

export const COUNT_ORG_OUTBOX_STATUS_SQL = `
  SELECT
    count(*) FILTER (WHERE status = 'PENDING')::text AS pending,
    count(*) FILTER (WHERE status = 'FAILED')::text AS failed
  FROM outbox_events
  WHERE organization_id = $1`;

export const FIND_ORG_LATEST_SUBSCRIPTION_SQL = `
  SELECT s.status, p.code AS plan_code, p.name AS plan_name
  FROM subscriptions s
  JOIN plans p ON p.id = s.plan_id
  WHERE s.organization_id = $1
  ORDER BY s.created_at DESC
  LIMIT 1`;

export const LIST_ORG_RECENT_AUDITS_SQL = `
  SELECT id, action, resource_type, outcome, created_at
  FROM audit_logs
  WHERE organization_id = $1
  ORDER BY created_at DESC
  LIMIT 10`;
