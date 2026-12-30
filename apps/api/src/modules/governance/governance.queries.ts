export function buildListApprovalWorkflowsSql(whereClause: string): string {
  return `
    SELECT id, organization_id, code, name, target_type, is_active, created_at
    FROM approval_workflows
    WHERE ${whereClause}
    ORDER BY created_at DESC
  `;
}

export const LIST_APPROVAL_WORKFLOWS_SELECT_APPROVAL_STEPS_SQL = `
  SELECT s.id, s.approval_workflow_id, s.step_order, s.approver_role_id,
         r.name AS approver_role_name, r.code AS approver_role_code,
         s.min_amount_threshold::text AS min_amount_threshold
  FROM approval_steps s
  LEFT JOIN roles r ON r.id = s.approver_role_id AND r.organization_id = s.organization_id
  WHERE s.organization_id = $1 AND s.approval_workflow_id = ANY($2::uuid[])
  ORDER BY s.step_order ASC
`;

export const SELECT_ORG_ROLES_BY_IDS_SQL = `
  SELECT id, code, name
  FROM roles
  WHERE organization_id = $1 AND id = ANY($2::uuid[])
`;

export const LIST_GOVERNANCE_ROLES_SQL = `
  SELECT id, code, name, is_system
  FROM roles
  WHERE organization_id = $1
  ORDER BY is_system DESC, name ASC
  LIMIT 200
`;

export const CREATE_APPROVAL_WORKFLOW_INSERT_APPROVAL_WORKFLOWS_SQL = `
  INSERT INTO approval_workflows (
    id, organization_id, code, name, target_type, is_active, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, true, NOW(), NOW())
  RETURNING id, organization_id, code, name, target_type, is_active, created_at
`;

export const CREATE_APPROVAL_WORKFLOW_INSERT_APPROVAL_STEPS_SQL = `
  INSERT INTO approval_steps (
    id, organization_id, approval_workflow_id, step_order,
    approver_role_id, min_amount_threshold, created_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5::numeric(20,4), NOW())
  RETURNING id, step_order, approver_role_id, min_amount_threshold::text AS min_amount_threshold
`;

export const LOCK_APPROVAL_WORKFLOW_FOR_UPDATE_SQL = `
  SELECT id, organization_id, code, name, target_type, is_active, created_at
  FROM approval_workflows
  WHERE id = $1 AND organization_id = $2
  FOR UPDATE
`;

export const MAX_SUBMITTED_STEP_FOR_WORKFLOW_SQL = `
  SELECT COALESCE(MAX(current_step_order), 0)::int AS max_step
  FROM approval_requests
  WHERE organization_id = $1
    AND approval_workflow_id = $2
    AND status = 'SUBMITTED'::"ApprovalStatus"
`;

export const UPDATE_APPROVAL_WORKFLOW_SQL = `
  UPDATE approval_workflows
  SET code = $3,
      name = $4,
      target_type = $5,
      is_active = $6,
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
  RETURNING id, organization_id, code, name, target_type, is_active, created_at
`;

export const DELETE_APPROVAL_STEPS_BY_WORKFLOW_SQL = `
  DELETE FROM approval_steps
  WHERE organization_id = $1 AND approval_workflow_id = $2
`;

export const CHECK_WORKFLOW_HAS_REQUESTS_SQL = `
  SELECT 1
  FROM approval_requests
  WHERE organization_id = $1 AND approval_workflow_id = $2
  LIMIT 1
`;

export const DELETE_APPROVAL_WORKFLOW_SQL = `
  DELETE FROM approval_workflows
  WHERE id = $1 AND organization_id = $2
`;

export const LIST_APPROVAL_REQUESTS_SELECT_APPROVAL_ACTIONS_SQL = `
  SELECT aa.id, aa.approval_request_id, aa.step_order, aa.decision, aa.comment,
         aa.acted_by_user_id, u.full_name AS actor_name, aa.acted_at
  FROM approval_actions aa
  LEFT JOIN users u ON u.id = aa.acted_by_user_id
  WHERE aa.organization_id = $1 AND aa.approval_request_id = ANY($2::uuid[])
  ORDER BY aa.acted_at ASC
`;

export const CREATE_APPROVAL_REQUEST_SELECT_APPROVAL_WORKFLOWS_SQL = `
  SELECT id, name, target_type
  FROM approval_workflows
  WHERE id = $1 AND organization_id = $2 AND is_active = true
`;

export const CHECK_DUPLICATE_SUBMITTED_APPROVAL_SQL = `
  SELECT id
  FROM approval_requests
  WHERE organization_id = $1
    AND target_type = $2
    AND target_id = $3
    AND status = 'SUBMITTED'::"ApprovalStatus"
  LIMIT 1
`;

export const CREATE_APPROVAL_REQUEST_INSERT_APPROVAL_REQUESTS_SQL = `
  INSERT INTO approval_requests (
    id, organization_id, approval_workflow_id, target_type, target_id,
    current_step_order, status, requested_by_user_id, requested_at, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4,
    1, 'SUBMITTED'::"ApprovalStatus", $5, NOW(), NOW(), NOW()
  )
  RETURNING id, organization_id, approval_workflow_id, target_type, target_id,
            current_step_order, status::text AS status, requested_by_user_id, requested_at, resolved_at
`;

export const ACT_ON_APPROVAL_SELECT_APPROVAL_REQUESTS_SQL = `
  SELECT id, approval_workflow_id, target_type, target_id,
         current_step_order, status::text AS status, requested_by_user_id
  FROM approval_requests
  WHERE id = $1 AND organization_id = $2
  FOR UPDATE
`;

export const RESOLVE_PURCHASE_ORDER_BRANCH_SQL = `
  SELECT branch_id
  FROM purchase_orders
  WHERE organization_id = $1 AND id = $2
  LIMIT 1
`;

export const RESOLVE_STOCK_COUNT_BRANCH_SQL = `
  SELECT COALESCE(sc.branch_id, w.branch_id) AS branch_id
  FROM stock_counts sc
  LEFT JOIN warehouses w
    ON w.id = sc.warehouse_id
   AND w.organization_id = sc.organization_id
  WHERE sc.organization_id = $1 AND sc.id = $2
  LIMIT 1
`;

export const RESOLVE_REFUND_BRANCH_SQL = `
  SELECT branch_id
  FROM refunds
  WHERE organization_id = $1 AND id = $2
  LIMIT 1
`;

export const RESOLVE_STOCK_TRANSFER_BRANCH_SQL = `
  SELECT COALESCE(ws.branch_id, wd.branch_id) AS branch_id
  FROM stock_transfers st
  LEFT JOIN warehouses ws
    ON ws.id = st.source_warehouse_id
   AND ws.organization_id = st.organization_id
  LEFT JOIN warehouses wd
    ON wd.id = st.destination_warehouse_id
   AND wd.organization_id = st.organization_id
  WHERE st.organization_id = $1 AND st.id = $2
  LIMIT 1
`;

export const SELECT_CURRENT_APPROVAL_STEP_ROLE_SQL = `
  SELECT s.id, s.approver_role_id, r.name AS approver_role_name
  FROM approval_steps s
  JOIN roles r ON r.id = s.approver_role_id AND r.organization_id = s.organization_id
  WHERE s.organization_id = $1
    AND s.approval_workflow_id = $2
    AND s.step_order = $3
  LIMIT 1
`;

export const CHECK_USER_HOLDS_APPROVER_ROLE_SQL = `
  SELECT 1
  FROM memberships m
  JOIN membership_roles mr
    ON mr.membership_id = m.id
   AND mr.organization_id = m.organization_id
  JOIN roles r
    ON r.id = mr.role_id
   AND r.organization_id = mr.organization_id
  WHERE m.organization_id = $1
    AND m.user_id = $2
    AND m.status = 'ACTIVE'::"MembershipStatus"
    AND (
      ($3::uuid IS NOT NULL AND mr.role_id = $3::uuid)
      OR r.code = 'ORG_OWNER'
    )
    AND (
      mr.branch_id IS NULL
      OR ($4::uuid IS NOT NULL AND mr.branch_id = $4::uuid)
    )
  LIMIT 1
`;

export const ACT_ON_APPROVAL_INSERT_APPROVAL_ACTIONS_SQL = `
  INSERT INTO approval_actions (
    id, organization_id, approval_request_id, step_order,
    decision, comment, acted_by_user_id, acted_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, NOW())
`;

export const ACT_ON_APPROVAL_SELECT_APPROVAL_STEPS_SQL = `
  SELECT step_order FROM approval_steps
  WHERE organization_id = $1 AND approval_workflow_id = $2 AND step_order > $3
  ORDER BY step_order ASC LIMIT 1
`;

export const ACT_ON_APPROVAL_UPDATE_APPROVAL_REQUESTS_SQL = `
  UPDATE approval_requests
  SET status = $1::"ApprovalStatus",
      current_step_order = $2,
      resolved_at = CASE WHEN $3 THEN NOW() ELSE resolved_at END,
      updated_at = NOW()
  WHERE id = $4 AND organization_id = $5
`;

export const CANCEL_APPROVAL_REQUEST_SQL = `
  UPDATE approval_requests
  SET status = 'CANCELLED'::"ApprovalStatus",
      resolved_at = NOW(),
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const ACT_ON_APPROVAL_SELECT_APPROVAL_REQUESTS_2_SQL = `
  SELECT ar.id, ar.organization_id, ar.approval_workflow_id, aw.name AS workflow_name,
         ar.target_type, ar.target_id, ar.current_step_order,
         cur_r.name AS current_approver_role_name,
         ar.status::text AS status,
         ar.requested_by_user_id, req_u.full_name AS requester_name,
         ar.requested_at, ar.resolved_at
  FROM approval_requests ar
  JOIN approval_workflows aw
    ON aw.id = ar.approval_workflow_id AND aw.organization_id = ar.organization_id
  LEFT JOIN users req_u ON req_u.id = ar.requested_by_user_id
  LEFT JOIN approval_steps cur_s
    ON cur_s.approval_workflow_id = ar.approval_workflow_id
   AND cur_s.organization_id = ar.organization_id
   AND cur_s.step_order = ar.current_step_order
  LEFT JOIN roles cur_r
    ON cur_r.id = cur_s.approver_role_id
   AND cur_r.organization_id = ar.organization_id
  WHERE ar.id = $1 AND ar.organization_id = $2
`;

export const ACT_ON_APPROVAL_SELECT_APPROVAL_ACTIONS_SQL = `
  SELECT aa.id, aa.approval_request_id, aa.step_order, aa.decision, aa.comment,
         aa.acted_by_user_id, u.full_name AS actor_name, aa.acted_at
  FROM approval_actions aa
  LEFT JOIN users u ON u.id = aa.acted_by_user_id
  WHERE aa.organization_id = $1 AND aa.approval_request_id = $2
  ORDER BY aa.acted_at ASC
`;

export function buildListApprovalRequestsSELECTApprovalRequestsSql(whereClause: string): string {
  return `SELECT ar.id, ar.organization_id, ar.approval_workflow_id, aw.name AS workflow_name,
                 ar.target_type, ar.target_id, ar.current_step_order,
                 cur_r.name AS current_approver_role_name,
                 ar.status::text AS status,
                 ar.requested_by_user_id, req_u.full_name AS requester_name,
                 ar.requested_at, ar.resolved_at
          FROM approval_requests ar
          JOIN approval_workflows aw
            ON aw.id = ar.approval_workflow_id AND aw.organization_id = ar.organization_id
          LEFT JOIN users req_u ON req_u.id = ar.requested_by_user_id
          LEFT JOIN approval_steps cur_s
            ON cur_s.approval_workflow_id = ar.approval_workflow_id
           AND cur_s.organization_id = ar.organization_id
           AND cur_s.step_order = ar.current_step_order
          LEFT JOIN roles cur_r
            ON cur_r.id = cur_s.approver_role_id
           AND cur_r.organization_id = ar.organization_id
          WHERE ${whereClause}
          ORDER BY ar.requested_at DESC`;
}

// =============================================================================
// CLINICAL PROTOCOLS
// =============================================================================

export function buildListClinicalProtocolsSql(whereClause: string): string {
  return `
    SELECT id, organization_id, code, title, category, is_active, created_at
    FROM clinical_protocols
    WHERE ${whereClause}
    ORDER BY created_at DESC
  `;
}

export const LIST_CLINICAL_PROTOCOLS_SELECT_CLINICAL_PROTOCOL_VERSIONS_SQL = `
  SELECT id, clinical_protocol_id, version_number, content_json,
         effective_from, retired_at, created_at
  FROM clinical_protocol_versions
  WHERE organization_id = $1 AND clinical_protocol_id = ANY($2::uuid[])
  ORDER BY version_number DESC
`;

export const CREATE_CLINICAL_PROTOCOL_INSERT_CLINICAL_PROTOCOLS_SQL = `
  INSERT INTO clinical_protocols (
    id, organization_id, code, title, category, is_active, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, true, NOW(), NOW())
  RETURNING id, organization_id, code, title, category, is_active, created_at
`;

export const LOCK_CLINICAL_PROTOCOL_FOR_UPDATE_SQL = `
  SELECT id, organization_id, code, title, category, is_active, created_at
  FROM clinical_protocols
  WHERE id = $1 AND organization_id = $2
  FOR UPDATE
`;

export const UPDATE_CLINICAL_PROTOCOL_SQL = `
  UPDATE clinical_protocols
  SET title = $3,
      category = $4,
      is_active = $5,
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
  RETURNING id, organization_id, code, title, category, is_active, created_at
`;

export const CHECK_PROTOCOL_HAS_VERSIONS_SQL = `
  SELECT 1
  FROM clinical_protocol_versions
  WHERE organization_id = $1 AND clinical_protocol_id = $2
  LIMIT 1
`;

export const DELETE_CLINICAL_PROTOCOL_SQL = `
  DELETE FROM clinical_protocols
  WHERE id = $1 AND organization_id = $2
`;

export const ADD_CLINICAL_PROTOCOL_VERSION_SELECT_CLINICAL_PROTOCOLS_SQL = `
  SELECT id FROM clinical_protocols WHERE id = $1 AND organization_id = $2 FOR UPDATE
`;

export const RETIRE_ACTIVE_PROTOCOL_VERSIONS_SQL = `
  UPDATE clinical_protocol_versions
  SET retired_at = CURRENT_DATE
  WHERE organization_id = $1
    AND clinical_protocol_id = $2
    AND retired_at IS NULL
`;

export const ADD_CLINICAL_PROTOCOL_VERSION_SELECT_CLINICAL_PROTOCOL_VERSIONS_SQL = `
  SELECT COALESCE(MAX(version_number), 0)::int AS max_ver
  FROM clinical_protocol_versions
  WHERE organization_id = $1 AND clinical_protocol_id = $2
`;

export const ADD_CLINICAL_PROTOCOL_VERSION_INSERT_CLINICAL_PROTOCOL_VERSIONS_SQL = `
  INSERT INTO clinical_protocol_versions (
    id, organization_id, clinical_protocol_id, version_number,
    content_json, effective_from, created_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4::jsonb, $5::date, NOW())
  RETURNING id, clinical_protocol_id, version_number, content_json, effective_from, retired_at, created_at
`;

// =============================================================================
// CLINICAL INCIDENTS & CORRECTIVE ACTIONS
// =============================================================================

export function buildListClinicalIncidentsSql(whereClause: string): string {
  return `
    SELECT ci.id, ci.organization_id, ci.branch_id, ci.pet_id, p.name AS pet_name,
           ci.incident_type, ci.severity::text AS severity, ci.description,
           ci.status::text AS status, ci.reported_by_user_id,
           rep_u.full_name AS reported_by_name, ci.occurred_at, ci.created_at
    FROM clinical_incidents ci
    LEFT JOIN pets p ON p.id = ci.pet_id AND p.organization_id = ci.organization_id
    LEFT JOIN users rep_u ON rep_u.id = ci.reported_by_user_id
    WHERE ${whereClause}
    ORDER BY ci.occurred_at DESC
  `;
}

export const SELECT_HYDRATED_CLINICAL_INCIDENT_SQL = `
  SELECT ci.id, ci.organization_id, ci.branch_id, ci.pet_id, p.name AS pet_name,
         ci.incident_type, ci.severity::text AS severity, ci.description,
         ci.status::text AS status, ci.reported_by_user_id,
         rep_u.full_name AS reported_by_name, ci.occurred_at, ci.created_at
  FROM clinical_incidents ci
  LEFT JOIN pets p ON p.id = ci.pet_id AND p.organization_id = ci.organization_id
  LEFT JOIN users rep_u ON rep_u.id = ci.reported_by_user_id
  WHERE ci.id = $1 AND ci.organization_id = $2 AND ci.branch_id = $3
  LIMIT 1
`;

export const LIST_CLINICAL_INCIDENTS_SELECT_CORRECTIVE_ACTIONS_SQL = `
  SELECT ca.id, ca.clinical_incident_id, ca.action_plan, ca.owner_user_id,
         u.full_name AS owner_name, ca.due_date, ca.completed_at, ca.created_at
  FROM corrective_actions ca
  LEFT JOIN users u ON u.id = ca.owner_user_id
  WHERE ca.organization_id = $1 AND ca.clinical_incident_id = ANY($2::uuid[])
  ORDER BY ca.created_at ASC
`;

export const SELECT_PET_IN_ORG_SQL = `
  SELECT id, name
  FROM pets
  WHERE organization_id = $1 AND id = $2 AND deleted_at IS NULL
  LIMIT 1
`;

export const SELECT_ACTIVE_MEMBER_USER_SQL = `
  SELECT m.user_id, u.full_name
  FROM memberships m
  JOIN users u ON u.id = m.user_id
  WHERE m.organization_id = $1
    AND m.user_id = $2
    AND m.status = 'ACTIVE'::"MembershipStatus"
  LIMIT 1
`;

export const LIST_ACTIVE_STAFF_OPTIONS_SQL = `
  SELECT m.user_id, u.full_name, u.email
  FROM memberships m
  JOIN users u ON u.id = m.user_id
  WHERE m.organization_id = $1
    AND m.status = 'ACTIVE'::"MembershipStatus"
  ORDER BY u.full_name ASC
  LIMIT 200
`;

export const LIST_PET_OPTIONS_SQL = `
  SELECT p.id, p.name, sp.name AS species_name
  FROM pets p
  LEFT JOIN species sp ON sp.id = p.species_id
  WHERE p.organization_id = $1
    AND p.deleted_at IS NULL
    AND ($2::text IS NULL OR p.name ILIKE $2)
  ORDER BY p.name ASC
  LIMIT 80
`;

export const CREATE_CLINICAL_INCIDENT_INSERT_CLINICAL_INCIDENTS_SQL = `
  INSERT INTO clinical_incidents (
    id, organization_id, branch_id, pet_id, incident_type, severity,
    description, status, reported_by_user_id, occurred_at, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, $5::"SeverityLevel",
    $6, 'REPORTED'::"IncidentStatus", $7, COALESCE($8::timestamptz, NOW()), NOW(), NOW()
  )
  RETURNING id
`;

export const LOCK_CLINICAL_INCIDENT_FOR_UPDATE_SQL = `
  SELECT id, organization_id, branch_id, pet_id, incident_type,
         severity::text AS severity, description, status::text AS status,
         reported_by_user_id, occurred_at, created_at
  FROM clinical_incidents
  WHERE id = $1 AND organization_id = $2 AND branch_id = $3
  FOR UPDATE
`;

export const UPDATE_CLINICAL_INCIDENT_FULL_SQL = `
  UPDATE clinical_incidents
  SET status = $4::"IncidentStatus",
      pet_id = $5,
      incident_type = $6,
      severity = $7::"SeverityLevel",
      description = $8,
      occurred_at = $9::timestamptz,
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2 AND branch_id = $3
`;

export const COUNT_COMPLETED_CAPAS_SQL = `
  SELECT COUNT(*)::int AS completed_cnt
  FROM corrective_actions
  WHERE organization_id = $1
    AND clinical_incident_id = $2
    AND completed_at IS NOT NULL
`;

export const DELETE_CAPAS_BY_INCIDENT_SQL = `
  DELETE FROM corrective_actions
  WHERE organization_id = $1 AND clinical_incident_id = $2
`;

export const DELETE_CLINICAL_INCIDENT_SQL = `
  DELETE FROM clinical_incidents
  WHERE id = $1 AND organization_id = $2 AND branch_id = $3
`;

export const ADD_CORRECTIVE_ACTION_INSERT_CORRECTIVE_ACTIONS_SQL = `
  INSERT INTO corrective_actions (
    id, organization_id, clinical_incident_id, action_plan,
    owner_user_id, due_date, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5::date, NOW(), NOW())
  RETURNING id, clinical_incident_id, action_plan, owner_user_id, due_date, completed_at, created_at
`;

export const LOCK_CORRECTIVE_ACTION_FOR_UPDATE_SQL = `
  SELECT id, clinical_incident_id, action_plan, owner_user_id, due_date, completed_at, created_at
  FROM corrective_actions
  WHERE id = $1 AND clinical_incident_id = $2 AND organization_id = $3
  FOR UPDATE
`;

export const UPDATE_CORRECTIVE_ACTION_SQL = `
  UPDATE corrective_actions
  SET action_plan = $4,
      owner_user_id = $5,
      due_date = $6::date,
      completed_at = CASE
        WHEN $7::boolean IS TRUE THEN COALESCE(completed_at, NOW())
        WHEN $7::boolean IS FALSE THEN NULL
        ELSE completed_at
      END,
      updated_at = NOW()
  WHERE id = $1 AND clinical_incident_id = $2 AND organization_id = $3
  RETURNING id, clinical_incident_id, action_plan, owner_user_id, due_date, completed_at, created_at
`;

export const DELETE_CORRECTIVE_ACTION_SQL = `
  DELETE FROM corrective_actions
  WHERE id = $1 AND clinical_incident_id = $2 AND organization_id = $3
`;

// =============================================================================
// MEDICAL ACCESS LOGS
// =============================================================================

export const SELECT_ORG_TIMEZONE_SQL = `
  SELECT COALESCE(NULLIF(TRIM(timezone), ''), 'Asia/Jakarta') AS timezone
  FROM organizations
  WHERE id = $1
  LIMIT 1
`;

export function buildListMedicalAccessLogsSql(whereClause: string): string {
  return `
    SELECT m.id, m.organization_id, m.branch_id, b.name AS branch_name,
           m.actor_user_id, u.full_name AS actor_name,
           m.pet_id, p.name AS pet_name,
           m.resource_type, m.resource_id, m.file_asset_id,
           m.access_action, m.correlation_id, m.ip_address, m.accessed_at
    FROM medical_access_logs m
    LEFT JOIN branches b ON b.id = m.branch_id AND b.organization_id = m.organization_id
    LEFT JOIN users u ON u.id = m.actor_user_id
    LEFT JOIN pets p ON p.id = m.pet_id AND p.organization_id = m.organization_id
    WHERE ${whereClause}
    ORDER BY m.accessed_at DESC, m.id DESC
  `;
}
