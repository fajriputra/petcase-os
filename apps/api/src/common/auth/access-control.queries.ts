export const CAN_ACTIVATE_SELECT_USER_SESSIONS_SQL = `SELECT s.id AS session_id, s.revoked_at, s.expires_at,
              u.id AS user_id, u.email, u.full_name, u.principal_type, u.is_active
       FROM user_sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.id = $1 AND s.user_id = $2
       LIMIT 1`;

export const CAN_ACTIVATE_SELECT_ORGANIZATIONS_SQL = `SELECT id, status FROM organizations WHERE id = $1 AND deleted_at IS NULL LIMIT 1`;

export const RESOLVE_MEMBER_AUTHZ_SELECT_MEMBERSHIPS_SQL = `SELECT id, status, branch_scope_mode
         FROM memberships
         WHERE organization_id = $1 AND user_id = $2
         LIMIT 1`;

export const RESOLVE_MEMBER_AUTHZ_SELECT_MEMBERSHIP_BRANCHES_SQL = `SELECT branch_id FROM membership_branches WHERE organization_id = $1 AND membership_id = $2`;

export const RESOLVE_MEMBER_AUTHZ_SELECT_MEMBERSHIP_ROLES_SQL = `SELECT mr.branch_id, p.code
         FROM membership_roles mr
         JOIN role_permissions rp
           ON rp.role_id = mr.role_id AND rp.organization_id = mr.organization_id
         JOIN permissions p ON p.id = rp.permission_id
         WHERE mr.organization_id = $1 AND mr.membership_id = $2`;

export const RESOLVE_ORG_ENTITLEMENTS_SELECT_SUBSCRIPTIONS_SQL = `SELECT status FROM subscriptions WHERE organization_id = $1 ORDER BY created_at DESC LIMIT 1`;

export const RESOLVE_ORG_ENTITLEMENTS_SELECT_ORGANIZATION_ENTITLEMENTS_SQL = `SELECT feature_code, entitlement_type, is_enabled, limit_value
         FROM organization_entitlements
         WHERE organization_id = $1`;
