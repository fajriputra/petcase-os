export const LIST_APPROVAL_WORKFLOWS_SELECT_APPROVAL_WORKFLOWS_SQL = `
  SELECT id, organization_id, code, name, target_type, is_active, created_at
  FROM approval_workflows
  WHERE organization_id = $1
  ORDER BY created_at DESC
`;

export const LIST_APPROVAL_WORKFLOWS_SELECT_APPROVAL_STEPS_SQL = `
  SELECT id, approval_workflow_id, step_order, approver_role_id,
         min_amount_threshold::text AS min_amount_threshold
  FROM approval_steps
  WHERE organization_id = $1 AND approval_workflow_id = ANY($2::uuid[])
  ORDER BY step_order ASC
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

export const LIST_APPROVAL_REQUESTS_SELECT_APPROVAL_ACTIONS_SQL = `
  SELECT id, approval_request_id, step_order, decision, comment, acted_by_user_id, acted_at
  FROM approval_actions
  WHERE organization_id = $1 AND approval_request_id = ANY($2::uuid[])
  ORDER BY acted_at ASC
`;

export const CREATE_APPROVAL_REQUEST_SELECT_APPROVAL_WORKFLOWS_SQL = `SELECT id, name, target_type FROM approval_workflows WHERE id = $1 AND organization_id = $2 AND is_active = true`;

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
  SELECT id, approval_workflow_id, current_step_order, status::text AS status
  FROM approval_requests
  WHERE id = $1 AND organization_id = $2
  FOR UPDATE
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

export const ACT_ON_APPROVAL_SELECT_APPROVAL_REQUESTS_2_SQL = `
  SELECT ar.id, ar.organization_id, ar.approval_workflow_id, aw.name AS workflow_name,
         ar.target_type, ar.target_id, ar.current_step_order, ar.status::text AS status,
         ar.requested_by_user_id, ar.requested_at, ar.resolved_at
  FROM approval_requests ar
  JOIN approval_workflows aw
    ON aw.id = ar.approval_workflow_id AND aw.organization_id = ar.organization_id
  WHERE ar.id = $1 AND ar.organization_id = $2
`;

export const ACT_ON_APPROVAL_SELECT_APPROVAL_ACTIONS_SQL = `
  SELECT id, approval_request_id, step_order, decision, comment, acted_by_user_id, acted_at
  FROM approval_actions
  WHERE organization_id = $1 AND approval_request_id = $2
  ORDER BY acted_at ASC
`;

export const LIST_CLINICAL_PROTOCOLS_SELECT_CLINICAL_PROTOCOLS_SQL = `
  SELECT id, organization_id, code, title, category, is_active, created_at
  FROM clinical_protocols
  WHERE organization_id = $1
  ORDER BY created_at DESC
`;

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

export const ADD_CLINICAL_PROTOCOL_VERSION_SELECT_CLINICAL_PROTOCOLS_SQL = `SELECT id FROM clinical_protocols WHERE id = $1 AND organization_id = $2 FOR UPDATE`;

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

export const LIST_CLINICAL_INCIDENTS_SELECT_CLINICAL_INCIDENTS_SQL = `
  SELECT id, organization_id, branch_id, pet_id, incident_type,
         severity::text AS severity, description, status::text AS status,
         reported_by_user_id, occurred_at, created_at
  FROM clinical_incidents
  WHERE organization_id = $1 AND branch_id = $2
  ORDER BY occurred_at DESC
  LIMIT 200
`;

export const LIST_CLINICAL_INCIDENTS_SELECT_CORRECTIVE_ACTIONS_SQL = `
  SELECT id, clinical_incident_id, action_plan, owner_user_id, due_date, completed_at, created_at
  FROM corrective_actions
  WHERE organization_id = $1 AND clinical_incident_id = ANY($2::uuid[])
  ORDER BY created_at ASC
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
  RETURNING id, organization_id, branch_id, pet_id, incident_type,
            severity::text AS severity, description, status::text AS status,
            reported_by_user_id, occurred_at, created_at
`;

export const UPDATE_CLINICAL_INCIDENT_UPDATE_CLINICAL_INCIDENTS_SQL = `
  UPDATE clinical_incidents
  SET status = $1::"IncidentStatus", updated_at = NOW()
  WHERE id = $2 AND organization_id = $3 AND branch_id = $4
  RETURNING id, organization_id, branch_id, pet_id, incident_type,
            severity::text AS severity, description, status::text AS status,
            reported_by_user_id, occurred_at, created_at
`;

export const ADD_CORRECTIVE_ACTION_SELECT_CLINICAL_INCIDENTS_SQL = `SELECT id FROM clinical_incidents WHERE id = $1 AND organization_id = $2 AND branch_id = $3`;

export const ADD_CORRECTIVE_ACTION_INSERT_CORRECTIVE_ACTIONS_SQL = `
  INSERT INTO corrective_actions (
    id, organization_id, clinical_incident_id, action_plan,
    owner_user_id, due_date, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5::date, NOW(), NOW())
  RETURNING id, clinical_incident_id, action_plan, owner_user_id, due_date, completed_at, created_at
`;

export function buildListApprovalRequestsSELECTApprovalRequestsSql(whereClause: string): string {
  return `SELECT ar.id, ar.organization_id, ar.approval_workflow_id, aw.name AS workflow_name,
                ar.target_type, ar.target_id, ar.current_step_order, ar.status::text AS status,
                ar.requested_by_user_id, ar.requested_at, ar.resolved_at
         FROM approval_requests ar
         JOIN approval_workflows aw
           ON aw.id = ar.approval_workflow_id AND aw.organization_id = ar.organization_id
         WHERE ${whereClause}
         ORDER BY ar.requested_at DESC
         LIMIT 200`;
}
