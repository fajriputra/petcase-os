export const VERIFY_BRANCH_STREAM_ACCESS_SQL = `
  SELECT
    m.id AS membership_id,
    m.branch_scope_mode::text AS branch_scope_mode,
    (
      m.branch_scope_mode = 'ALL_BRANCHES'::"BranchScopeMode"
      OR EXISTS (
        SELECT 1
        FROM membership_branches mb
        WHERE mb.organization_id = m.organization_id
          AND mb.membership_id = m.id
          AND mb.branch_id = $3
      )
    ) AS has_branch_access
  FROM memberships m
  JOIN organizations o
    ON o.id = m.organization_id
   AND o.status = 'ACTIVE'::"OrgStatus"
   AND o.deleted_at IS NULL
  JOIN branches b ON b.id = $3 AND b.organization_id = m.organization_id AND b.deleted_at IS NULL
  WHERE m.organization_id = $1
    AND m.user_id = $2
    AND m.status = 'ACTIVE'::"MembershipStatus"
  LIMIT 1
`;
