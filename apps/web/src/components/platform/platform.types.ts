export type PlatformAccessScope = 'METADATA_ONLY' | 'CLINICAL_EMERGENCY_APPROVED';

export interface PlatformAccessGrantRow {
  id: string;
  organization_id: string;
  organization_name: string;
  organization_slug: string;
  scope: PlatformAccessScope;
  reason: string;
  ticket_ref: string | null;
  starts_at: string;
  expires_at: string;
  revoked_at: string | null;
  is_active: boolean;
  created_at: string;
}

export interface OrganizationDiagnosticsPayload {
  grant_id: string;
  grant_scope: PlatformAccessScope;
  organization: {
    id: string;
    name: string;
    slug: string;
    status: string;
    business_type: string;
    timezone: string;
    currency_code: string;
    created_at: string;
  };
  counts: {
    active_branches: number;
    active_memberships: number;
    ready_files: number;
    pending_outbox_events: number;
    failed_outbox_events: number;
  };
  subscription: {
    status: string;
    plan_code: string;
    plan_name: string;
  } | null;
  recent_audit_actions: Array<{
    id: string;
    action: string;
    resource_type: string;
    outcome: string;
    created_at: string;
  }>;
}
