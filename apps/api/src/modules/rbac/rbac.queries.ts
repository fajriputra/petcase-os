export const SEED_SYSTEM_ROLES_IN_TX_SELECT_PERMISSIONS_SQL = `SELECT id, code FROM permissions`;

export const SEED_SYSTEM_ROLES_IN_TX_INSERT_ROLES_SQL = `
  INSERT INTO roles (id, organization_id, code, name, description, is_system, created_at, updated_at)
  VALUES (gen_random_uuid(), $1, $2, $3, $4, true, NOW(), NOW())
  RETURNING id
`;

export const SEED_SYSTEM_ROLES_IN_TX_INSERT_ROLE_PERMISSIONS_SQL = `
  INSERT INTO role_permissions (id, organization_id, role_id, permission_id, created_at)
  VALUES (gen_random_uuid(), $1, $2, $3, NOW())
  ON CONFLICT (organization_id, role_id, permission_id) DO NOTHING
`;

export const LIST_PERMISSIONS_SELECT_PERMISSIONS_SQL = `
  SELECT id, code, module_code, description
  FROM permissions
  WHERE code NOT LIKE 'platform.%'
    AND code <> 'governance.audit.read'
  ORDER BY module_code ASC, code ASC
`;

export const LIST_ROLES_SELECT_ROLES_SQL = `
  SELECT r.id, r.code, r.name, r.description, r.is_system, r.created_at,
         COALESCE((
           SELECT COUNT(DISTINCT mr.membership_id)::int
           FROM membership_roles mr
           WHERE mr.organization_id = r.organization_id AND mr.role_id = r.id
         ), 0) AS member_count
  FROM roles r
  WHERE r.organization_id = $1
  ORDER BY r.is_system DESC, r.code ASC
`;

export function buildListRolesSql(whereClause: string): string {
  return `
    SELECT r.id, r.code, r.name, r.description, r.is_system, r.created_at,
           COALESCE((
             SELECT COUNT(DISTINCT mr.membership_id)::int
             FROM membership_roles mr
             WHERE mr.organization_id = r.organization_id AND mr.role_id = r.id
           ), 0) AS member_count
    FROM roles r
    WHERE ${whereClause}
    ORDER BY r.is_system DESC, r.code ASC
  `;
}

export const LIST_ROLES_SELECT_ROLE_PERMISSIONS_SQL = `
  SELECT rp.role_id, p.code
  FROM role_permissions rp
  JOIN permissions p ON p.id = rp.permission_id
  WHERE rp.organization_id = $1
`;

export const CREATE_ROLE_SELECT_ROLES_SQL = `SELECT id FROM roles WHERE organization_id = $1 AND code = $2 LIMIT 1`;

export const CREATE_ROLE_SELECT_PERMISSIONS_SQL = `SELECT id, code FROM permissions WHERE code = ANY($1::text[])`;

export const CREATE_ROLE_INSERT_ROLES_SQL = `
  INSERT INTO roles (id, organization_id, code, name, description, is_system, created_at, updated_at)
  VALUES (gen_random_uuid(), $1, $2, $3, $4, false, NOW(), NOW())
  RETURNING id, created_at
`;

export const CREATE_ROLE_INSERT_ROLE_PERMISSIONS_SQL = `
  INSERT INTO role_permissions (id, organization_id, role_id, permission_id, created_at)
  VALUES (gen_random_uuid(), $1, $2, $3, NOW())
`;

export const UPDATE_ROLE_SELECT_ROLES_SQL = `
  SELECT id, code, name, description, is_system
  FROM roles
  WHERE id = $1 AND organization_id = $2
  LIMIT 1
`;

export const UPDATE_ROLE_DELETE_ROLE_PERMISSIONS_SQL = `DELETE FROM role_permissions WHERE organization_id = $1 AND role_id = $2`;

export const UPDATE_ROLE_UPDATE_ROLES_SQL = `
  UPDATE roles
  SET name = COALESCE($3, name),
      description = CASE WHEN $4::boolean THEN $5 ELSE description END,
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
  RETURNING id, code, name, description, is_system
`;

export const COUNT_ROLE_MEMBERS_SQL = `
  SELECT COUNT(DISTINCT membership_id)::int AS count
  FROM membership_roles
  WHERE organization_id = $1 AND role_id = $2
`;

export const CHECK_ROLE_USED_IN_APPROVAL_STEPS_SQL = `
  SELECT 1 AS used
  FROM approval_steps
  WHERE organization_id = $1 AND approver_role_id = $2
  LIMIT 1
`;

export const LOCK_ORGANIZATION_FOR_RBAC_SQL = `
  SELECT id FROM organizations WHERE id = $1 FOR UPDATE
`;

export const DELETE_ROLE_SQL = `
  DELETE FROM roles
  WHERE id = $1 AND organization_id = $2
  RETURNING id
`;

export const UPDATE_ROLE_SELECT_MEMBERSHIP_ROLES_SQL = `SELECT DISTINCT membership_id FROM membership_roles WHERE organization_id = $1 AND role_id = $2`;

export const UPDATE_ROLE_SELECT_ROLE_PERMISSIONS_SQL = `SELECT p.code FROM role_permissions rp JOIN permissions p ON p.id = rp.permission_id WHERE rp.organization_id = $1 AND rp.role_id = $2 ORDER BY p.code ASC`;

export const LIST_MEMBERSHIPS_SELECT_MEMBERSHIPS_SQL = `
  SELECT m.id, m.user_id, u.email, u.full_name, u.phone,
         m.status, m.branch_scope_mode, m.joined_at, m.created_at
  FROM memberships m
  JOIN users u ON u.id = m.user_id
  WHERE m.organization_id = $1
  ORDER BY m.created_at ASC
`;

export const LIST_MEMBERSHIPS_SELECT_MEMBERSHIP_BRANCHES_SQL = `SELECT membership_id, branch_id FROM membership_branches WHERE organization_id = $1`;

export const LIST_MEMBERSHIPS_SELECT_MEMBERSHIP_ROLES_SQL = `
  SELECT mr.membership_id, mr.role_id, r.code AS role_code, r.name AS role_name, mr.branch_id
  FROM membership_roles mr
  JOIN roles r ON r.id = mr.role_id AND r.organization_id = mr.organization_id
  WHERE mr.organization_id = $1
`;

export const INVITE_MEMBER_SELECT_USERS_SQL = `
  SELECT id, password_hash, principal_type::text AS principal_type
  FROM users
  WHERE email = $1
  LIMIT 1
`;

export const INVITE_MEMBER_INSERT_USERS_SQL = `
  INSERT INTO users (id, email, full_name, phone, principal_type, is_active, created_at, updated_at)
  VALUES (gen_random_uuid(), $1, $2, $3, 'TENANT_STAFF', true, NOW(), NOW())
  ON CONFLICT (email) DO UPDATE SET updated_at = users.updated_at
  RETURNING id
`;

export const INVITE_MEMBER_SELECT_ORGANIZATION_ENTITLEMENTS_SQL = `
  SELECT limit_value, is_enabled
  FROM organization_entitlements
  WHERE organization_id = $1 AND feature_code = 'limit.max_staff'
  FOR UPDATE
`;

export const INVITE_MEMBER_SELECT_MEMBERSHIPS_SQL = `
  SELECT count(*)::text AS count
  FROM memberships
  WHERE organization_id = $1 AND status IN ('INVITED', 'ACTIVE')
`;

export const INVITE_MEMBER_SELECT_MEMBERSHIPS_2_SQL = `SELECT id FROM memberships WHERE organization_id = $1 AND user_id = $2 LIMIT 1`;

export const INVITE_MEMBER_SELECT_BRANCHES_SQL = `SELECT id FROM branches WHERE organization_id = $1 AND id = ANY($2::uuid[]) AND deleted_at IS NULL`;

export const INVITE_MEMBER_INSERT_MEMBERSHIPS_SQL = `
  INSERT INTO memberships (
    id, organization_id, user_id, status, branch_scope_mode, invited_at, joined_at, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, 'ACTIVE', $3::"BranchScopeMode", NOW(), NOW(), NOW(), NOW())
  RETURNING id, status, created_at
`;

export const INVITE_MEMBER_INSERT_MEMBERSHIP_BRANCHES_SQL = `
  INSERT INTO membership_branches (id, organization_id, membership_id, branch_id, created_at)
  VALUES (gen_random_uuid(), $1, $2, $3, NOW())
`;

export const INVITE_MEMBER_SELECT_ORGANIZATIONS_SQL = `SELECT name FROM organizations WHERE id = $1 LIMIT 1`;

export const UPDATE_MEMBERSHIP_SELECT_MEMBERSHIPS_SQL = `SELECT id, user_id, status, branch_scope_mode::text AS branch_scope_mode FROM memberships WHERE id = $1 AND organization_id = $2 FOR UPDATE`;

export const LIST_MEMBERSHIP_EFFECTIVE_PERMISSIONS_SQL = `
  SELECT DISTINCT p.code
  FROM membership_roles mr
  JOIN role_permissions rp
    ON rp.role_id = mr.role_id AND rp.organization_id = mr.organization_id
  JOIN permissions p ON p.id = rp.permission_id
  WHERE mr.organization_id = $1 AND mr.membership_id = $2
`;

export const CHECK_MEMBERSHIP_IS_ORG_OWNER_SQL = `
  SELECT 1 AS is_owner
  FROM membership_roles mr
  JOIN roles r ON r.id = mr.role_id AND r.organization_id = mr.organization_id
  WHERE mr.organization_id = $1
    AND mr.membership_id = $2
    AND mr.branch_id IS NULL
    AND r.code = 'ORG_OWNER'
  LIMIT 1
`;

export const COUNT_OTHER_ACTIVE_ORG_OWNERS_SQL = `
  SELECT COUNT(DISTINCT m.id)::int AS count
  FROM memberships m
  JOIN membership_roles mr ON mr.membership_id = m.id AND mr.organization_id = m.organization_id
  JOIN roles r ON r.id = mr.role_id AND r.organization_id = mr.organization_id
  WHERE m.organization_id = $1
    AND m.status = 'ACTIVE'::"MembershipStatus"
    AND m.id <> $2
    AND mr.branch_id IS NULL
    AND r.code = 'ORG_OWNER'
`;

export const UPDATE_MEMBERSHIP_UPDATE_MEMBERSHIPS_SQL = `
  UPDATE memberships
  SET status = COALESCE($3::"MembershipStatus", status), updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
  RETURNING id, user_id, status, branch_scope_mode
`;

export const UPDATE_MEMBERSHIP_BRANCHES_SELECT_MEMBERSHIPS_SQL = `SELECT id, user_id, status::text AS status, branch_scope_mode::text AS branch_scope_mode FROM memberships WHERE id = $1 AND organization_id = $2 FOR UPDATE`;

export const UPDATE_MEMBERSHIP_BRANCHES_UPDATE_MEMBERSHIPS_SQL = `
  UPDATE memberships SET branch_scope_mode = $3::"BranchScopeMode", updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const UPDATE_MEMBERSHIP_BRANCHES_DELETE_MEMBERSHIP_BRANCHES_SQL = `DELETE FROM membership_branches WHERE organization_id = $1 AND membership_id = $2`;

export const PRUNE_STALE_BRANCH_MEMBERSHIP_ROLES_SQL = `
  DELETE FROM membership_roles
  WHERE organization_id = $1
    AND membership_id = $2
    AND branch_id IS NOT NULL
    AND NOT (branch_id = ANY($3::uuid[]))
`;

export const FIND_MEMBERSHIP_FOR_RESEND_INVITE_SQL = `
  SELECT m.id, m.user_id, m.status::text AS status, u.email, u.full_name, u.password_hash, o.name AS organization_name
  FROM memberships m
  JOIN users u ON u.id = m.user_id
  JOIN organizations o ON o.id = m.organization_id
  WHERE m.id = $1 AND m.organization_id = $2
  LIMIT 1
`;

export const FIND_MEMBERSHIP_DETAILS_FOR_ROLE_UPDATE_SQL = `
  SELECT id, user_id, status::text AS status, branch_scope_mode::text AS branch_scope_mode
  FROM memberships
  WHERE id = $1 AND organization_id = $2
  FOR UPDATE
`;

export const LIST_MEMBERSHIP_BRANCH_IDS_SQL = `
  SELECT branch_id
  FROM membership_branches
  WHERE organization_id = $1 AND membership_id = $2
`;

export const UPDATE_MEMBERSHIP_ROLES_SELECT_ROLES_SQL = `SELECT id, code FROM roles WHERE organization_id = $1 AND id = ANY($2::uuid[])`;

export const UPDATE_MEMBERSHIP_ROLES_SELECT_ROLE_PERMISSIONS_SQL = `
  SELECT DISTINCT p.code
  FROM role_permissions rp
  JOIN permissions p ON p.id = rp.permission_id
  WHERE rp.organization_id = $1 AND rp.role_id = ANY($2::uuid[])
`;

export const UPDATE_MEMBERSHIP_ROLES_DELETE_MEMBERSHIP_ROLES_SQL = `DELETE FROM membership_roles WHERE organization_id = $1 AND membership_id = $2`;

export const UPDATE_MEMBERSHIP_ROLES_INSERT_MEMBERSHIP_ROLES_SQL = `
  INSERT INTO membership_roles (id, organization_id, membership_id, role_id, branch_id, created_at)
  VALUES (gen_random_uuid(), $1, $2, $3, $4, NOW())
`;
