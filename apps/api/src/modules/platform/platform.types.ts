export type PlatformAccessScopeValue = 'METADATA_ONLY' | 'CLINICAL_EMERGENCY_APPROVED';

export interface PlatformAccessGrantView {
  id: string;
  operator_user_id: string;
  organization_id: string;
  organization_name: string;
  organization_slug: string;
  scope: PlatformAccessScopeValue;
  reason: string;
  ticket_ref: string | null;
  starts_at: string;
  expires_at: string;
  revoked_at: string | null;
  is_active: boolean;
  created_at: string;
}

export interface OrganizationDiagnosticsView {
  grant_id: string;
  grant_scope: PlatformAccessScopeValue;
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

export interface ListAccessGrantsQueryRow {
  id: string;
  operator_user_id: string;
  organization_id: string;
  scope: PlatformAccessScopeValue;
  reason: string;
  ticket_ref: string | null;
  starts_at: Date;
  expires_at: Date;
  revoked_at: Date | null;
  created_at: Date;
}

export interface CreateAccessGrantQueryRow {
  id: string;
  starts_at: Date;
  expires_at: Date;
  created_at: Date;
}

export interface RevokeAccessGrantQueryRow {
  id: string;
}

export interface GetOrganizationDiagnosticsQueryRow {
  id: string;
  scope: PlatformAccessScopeValue;
}

export interface GetOrganizationDiagnosticsQueryRow2 {
  count: string;
}

export interface GetOrganizationDiagnosticsQueryRow3 {
  pending: string;
  failed: string;
}

export interface GetOrganizationDiagnosticsQueryRow4 {
  status: string;
  plan_code: string;
  plan_name: string;
}

export interface GetOrganizationDiagnosticsQueryRow5 {
  id: string;
  action: string;
  resource_type: string;
  outcome: string;
  created_at: Date;
}

export interface ListAccessGrantsQueryRow2 {
  id: string;
  name: string;
  slug: string;
}

export interface RevokeAccessGrantQueryRow2 {
  id: string;
}

export interface GetOrganizationDiagnosticsQueryRow6 {
  id: string;
  name: string;
  slug: string;
  status: string;
  business_type: string;
  timezone: string;
  currency_code: string;
  created_at: Date;
}
