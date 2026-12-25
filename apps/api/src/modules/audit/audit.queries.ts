export const INSERT_AUDIT_LOG_SQL = `
  INSERT INTO audit_logs (
    id, organization_id, branch_id, actor_type, actor_user_id,
    action, resource_type, resource_id, outcome, reason,
    correlation_id, ip_address, user_agent, metadata, created_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3::"AuditActorType", $4,
    $5, $6, $7, $8::"AuditOutcome", $9,
    $10, $11, $12, $13::jsonb, NOW()
  )`;

export const INSERT_MEDICAL_ACCESS_LOG_SQL = `
  INSERT INTO medical_access_logs (
    id, organization_id, branch_id, actor_user_id, pet_id,
    resource_type, resource_id, file_asset_id, access_action,
    correlation_id, ip_address, accessed_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4,
    $5, $6, $7, $8,
    $9, $10, NOW()
  )`;

export function buildCountAuditLogsSql(conditions: string[]): string {
  return `
    SELECT COUNT(*)::int AS total
    FROM audit_logs
    WHERE ${conditions.join(' AND ')}`;
}

export function buildListAuditLogsSql(
  conditions: string[],
  limitParamIndex: number,
  offsetParamIndex?: number,
): string {
  const offsetSql = offsetParamIndex ? ` OFFSET $${offsetParamIndex}` : '';
  return `
    SELECT id, organization_id, branch_id, actor_type, actor_user_id,
           action, resource_type, resource_id, outcome, reason,
           correlation_id, ip_address, metadata, created_at
    FROM audit_logs
    WHERE ${conditions.join(' AND ')}
    ORDER BY created_at DESC, id DESC
    LIMIT $${limitParamIndex}${offsetSql}`;
}

export function buildListMedicalAccessLogsSql(
  conditions: string[],
  limitParamIndex: number,
): string {
  return `
    SELECT m.id, m.organization_id, m.branch_id, m.actor_user_id,
           u.full_name AS actor_name,
           m.pet_id, p.name AS pet_name,
           m.resource_type, m.resource_id, m.file_asset_id,
           m.access_action, m.correlation_id, m.ip_address, m.accessed_at
    FROM medical_access_logs m
    LEFT JOIN users u ON u.id = m.actor_user_id
    LEFT JOIN pets p ON p.id = m.pet_id AND p.organization_id = m.organization_id
    WHERE ${conditions.join(' AND ')}
    ORDER BY m.accessed_at DESC, m.id DESC
    LIMIT $${limitParamIndex}`;
}
