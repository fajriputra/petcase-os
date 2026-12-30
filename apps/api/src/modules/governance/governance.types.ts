export interface ApprovalStepView {
  id: string;
  step_order: number;
  approver_role_id: string;
  approver_role_name?: string | null;
  approver_role_code?: string | null;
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

export interface GovernanceRoleOption {
  id: string;
  code: string;
  name: string;
  is_system: boolean;
}

export interface GovernanceStaffOption {
  user_id: string;
  full_name: string;
  email: string;
}

export interface GovernancePetOption {
  id: string;
  name: string;
  species_name: string | null;
}

export interface ApprovalActionView {
  id: string;
  approval_request_id: string;
  step_order: number;
  decision: string;
  comment: string | null;
  acted_by_user_id: string;
  actor_name: string | null;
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
  current_approver_role_name?: string | null;
  status: string;
  requested_by_user_id: string;
  requester_name: string | null;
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
  owner_name: string | null;
  due_date: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface ClinicalIncidentView {
  id: string;
  organization_id: string;
  branch_id: string;
  pet_id: string | null;
  pet_name: string | null;
  incident_type: string;
  severity: string;
  description: string;
  status: string;
  reported_by_user_id: string;
  reported_by_name: string | null;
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
  approver_role_name: string | null;
  approver_role_code: string | null;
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
  current_approver_role_name: string | null;
  status: string;
  requested_by_user_id: string;
  requester_name: string | null;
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
  actor_name: string | null;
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
  target_type: string;
  target_id: string;
  current_step_order: number;
  status: string;
  requested_by_user_id: string;
}

export interface ActOnApprovalQueryRow2 {
  step_order: number;
}

export interface CurrentApprovalStepRoleRow {
  id: string;
  approver_role_id: string;
  approver_role_name: string;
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
  pet_name: string | null;
  incident_type: string;
  severity: string;
  description: string;
  status: string;
  reported_by_user_id: string;
  reported_by_name: string | null;
  occurred_at: Date;
  created_at: Date;
}

export interface ListClinicalIncidentsQueryRow2 {
  id: string;
  clinical_incident_id: string;
  action_plan: string;
  owner_user_id: string;
  owner_name: string | null;
  due_date: Date | null;
  completed_at: Date | null;
  created_at: Date;
}

export interface ListMedicalAccessLogsQueryRow {
  id: string;
  organization_id: string;
  branch_id: string | null;
  branch_name: string | null;
  actor_user_id: string;
  actor_name: string | null;
  pet_id: string | null;
  pet_name: string | null;
  resource_type: string;
  resource_id: string;
  file_asset_id: string | null;
  access_action: string;
  correlation_id: string | null;
  ip_address: string | null;
  accessed_at: Date;
}

export interface MedicalAccessLogView {
  id: string;
  organization_id: string;
  branch_id: string | null;
  branch_name: string | null;
  actor_user_id: string;
  actor_name: string | null;
  pet_id: string | null;
  pet_name: string | null;
  resource_type: string;
  resource_id: string;
  file_asset_id: string | null;
  access_action: string;
  correlation_id: string | null;
  ip_address: string | null;
  accessed_at: string;
}

export interface MedicalAccessLogListPayload {
  items: MedicalAccessLogView[];
  next_cursor: string | null;
  has_more: boolean;
}
