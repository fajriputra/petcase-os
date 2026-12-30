export interface GovernanceBranchOption {
  id: string;
  code: string;
  name: string;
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

export interface ApprovalStepItem {
  id: string;
  step_order: number;
  approver_role_id: string;
  approver_role_name?: string | null;
  approver_role_code?: string | null;
  min_amount_threshold: string | null;
}

export interface ApprovalWorkflowItem {
  id: string;
  code: string;
  name: string;
  target_type: 'PURCHASE_ORDER' | 'STOCK_COUNT' | 'REFUND' | 'STOCK_TRANSFER';
  is_active: boolean;
  steps: ApprovalStepItem[];
  created_at: string;
}

export interface ApprovalActionItem {
  id: string;
  approval_request_id: string;
  step_order: number;
  decision: string;
  comment: string | null;
  acted_by_user_id: string;
  actor_name: string | null;
  acted_at: string;
}

export interface ApprovalRequestItem {
  id: string;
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
  actions: ApprovalActionItem[];
}

export interface ClinicalProtocolVersionItem {
  id: string;
  clinical_protocol_id: string;
  version_number: number;
  content_json: Record<string, unknown>;
  effective_from: string;
  retired_at: string | null;
  created_at: string;
}

export interface ClinicalProtocolItem {
  id: string;
  code: string;
  title: string;
  category: 'TRIAGE' | 'SURGERY_CHECKLIST' | 'MONITORING' | 'ANESTHESIA';
  is_active: boolean;
  versions: ClinicalProtocolVersionItem[];
  created_at: string;
}

export interface CorrectiveActionItem {
  id: string;
  clinical_incident_id: string;
  action_plan: string;
  owner_user_id: string;
  owner_name: string | null;
  due_date: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface ClinicalIncidentItem {
  id: string;
  branch_id: string;
  pet_id: string | null;
  pet_name: string | null;
  incident_type: 'MEDICATION_ERROR' | 'SURGERY_COMPLICATION' | 'BOARDING_INCIDENT' | 'SAFETY';
  severity: 'MILD' | 'MODERATE' | 'SEVERE' | 'CRITICAL';
  description: string;
  status: 'REPORTED' | 'UNDER_INVESTIGATION' | 'ACTION_REQUIRED' | 'RESOLVED' | 'CLOSED';
  reported_by_user_id: string;
  reported_by_name: string | null;
  occurred_at: string;
  created_at: string;
  corrective_actions: CorrectiveActionItem[];
}

export interface MedicalAccessLogItem {
  id: string;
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
