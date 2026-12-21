export interface ApprovalRequestItem {
  id: string;
  workflow_name?: string;
  target_type: string;
  target_id: string;
  current_step_order: number;
  status: string;
  requested_at: string;
}

export interface ClinicalProtocolItem {
  id: string;
  code: string;
  title: string;
  category: string;
  is_active: boolean;
  versions: Array<{ id: string; version_number: number; effective_from: string }>;
}

export interface ClinicalIncidentItem {
  id: string;
  incident_type: string;
  severity: string;
  description: string;
  status: string;
  occurred_at: string;
  corrective_actions: Array<{ id: string; action_plan: string; due_date: string | null }>;
}

export interface MedicalAccessLogItem {
  id: string;
  actor_name: string | null;
  pet_name: string | null;
  resource_type: string;
  resource_id: string;
  access_action: string;
  accessed_at: string;
}
