export interface ApprovalStepView {
  id: string;
  step_order: number;
  approver_role_id: string;
  min_amount_threshold: string | null;
}

export interface ApprovalWorkflowView {
  id: string;
  organization_id: string;
  code: string;
  name: string;
  target_type: string;
  is_active: boolean;
  steps: ApprovalStepView[];
  created_at: string;
}

export interface ApprovalActionView {
  id: string;
  approval_request_id: string;
  step_order: number;
  decision: string;
  comment: string | null;
  acted_by_user_id: string;
  acted_at: string;
}

export interface ApprovalRequestView {
  id: string;
  organization_id: string;
  approval_workflow_id: string;
  workflow_name?: string;
  target_type: string;
  target_id: string;
  current_step_order: number;
  status: string;
  requested_by_user_id: string;
  requested_at: string;
  resolved_at: string | null;
  actions: ApprovalActionView[];
}

export interface ClinicalProtocolVersionView {
  id: string;
  clinical_protocol_id: string;
  version_number: number;
  content_json: Record<string, unknown>;
  effective_from: string;
  retired_at: string | null;
  created_at: string;
}

export interface ClinicalProtocolView {
  id: string;
  organization_id: string;
  code: string;
  title: string;
  category: string;
  is_active: boolean;
  versions: ClinicalProtocolVersionView[];
  created_at: string;
}

export interface CorrectiveActionView {
  id: string;
  clinical_incident_id: string;
  action_plan: string;
  owner_user_id: string;
  due_date: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface ClinicalIncidentView {
  id: string;
  organization_id: string;
  branch_id: string;
  pet_id: string | null;
  incident_type: string;
  severity: string;
  description: string;
  status: string;
  reported_by_user_id: string;
  occurred_at: string;
  created_at: string;
  corrective_actions: CorrectiveActionView[];
}

export interface ListApprovalWorkflowsQueryRow {
  id: string;
  organization_id: string;
  code: string;
  name: string;
  target_type: string;
  is_active: boolean;
  created_at: Date;
}

export interface ListApprovalWorkflowsQueryRow2 {
  id: string;
  approval_workflow_id: string;
  step_order: number;
  approver_role_id: string;
  min_amount_threshold: string | null;
}

export interface CreateApprovalWorkflowQueryRow {
  id: string;
  step_order: number;
  approver_role_id: string;
  min_amount_threshold: string | null;
}

export interface ListApprovalRequestsQueryRow {
  id: string;
  organization_id: string;
  approval_workflow_id: string;
  workflow_name: string;
  target_type: string;
  target_id: string;
  current_step_order: number;
  status: string;
  requested_by_user_id: string;
  requested_at: Date;
  resolved_at: Date | null;
}

export interface ListApprovalRequestsQueryRow2 {
  id: string;
  approval_request_id: string;
  step_order: number;
  decision: string;
  comment: string | null;
  acted_by_user_id: string;
  acted_at: Date;
}

export interface CreateApprovalRequestQueryRow {
  id: string;
  name: string;
  target_type: string;
}

export interface CreateApprovalRequestQueryRow2 {
  id: string;
  organization_id: string;
  approval_workflow_id: string;
  target_type: string;
  target_id: string;
  current_step_order: number;
  status: string;
  requested_by_user_id: string;
  requested_at: Date;
  resolved_at: Date | null;
}

export interface ActOnApprovalQueryRow {
  id: string;
  approval_workflow_id: string;
  current_step_order: number;
  status: string;
}

export interface ActOnApprovalQueryRow2 {
  step_order: number;
}

export interface ListClinicalProtocolsQueryRow {
  id: string;
  organization_id: string;
  code: string;
  title: string;
  category: string;
  is_active: boolean;
  created_at: Date;
}

export interface ListClinicalProtocolsQueryRow2 {
  id: string;
  clinical_protocol_id: string;
  version_number: number;
  content_json: Record<string, unknown>;
  effective_from: Date;
  retired_at: Date | null;
  created_at: Date;
}

export interface AddClinicalProtocolVersionQueryRow {
  id: string;
}

export interface AddClinicalProtocolVersionQueryRow2 {
  max_ver: number;
}

export interface ListClinicalIncidentsQueryRow {
  id: string;
  organization_id: string;
  branch_id: string;
  pet_id: string | null;
  incident_type: string;
  severity: string;
  description: string;
  status: string;
  reported_by_user_id: string;
  occurred_at: Date;
  created_at: Date;
}

export interface ListClinicalIncidentsQueryRow2 {
  id: string;
  clinical_incident_id: string;
  action_plan: string;
  owner_user_id: string;
  due_date: Date | null;
  completed_at: Date | null;
  created_at: Date;
}
