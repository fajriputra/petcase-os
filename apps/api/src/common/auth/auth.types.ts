import type { RequestWithCorrelation } from '../middleware/correlation-id.middleware';

export type RouteScopeType =
  'PUBLIC' | 'AUTH_ONLY' | 'ORG_WIDE' | 'ORG_READ_BRANCH_WRITE' | 'BRANCH_SCOPED';

export type PrincipalType = 'TENANT_STAFF' | 'PORTAL_CUSTOMER' | 'PLATFORM_ADMIN';

export type AuthTransport = 'COOKIE' | 'BEARER';

export interface AuthContext {
  userId: string;
  sessionId: string;
  email: string;
  fullName: string;
  principalType: PrincipalType;
  mfaVerified: boolean;
  transport: AuthTransport;
  organizationId?: string;
  membershipId?: string;
  branchScopeMode?: 'EXPLICIT' | 'ALL_BRANCHES';
  allowedBranchIds: string[];
  activeBranchId?: string;
  effectivePermissions: string[];
  subscriptionStatus?: string;
}

export interface RequestWithAuth extends RequestWithCorrelation {
  auth?: AuthContext;
}

export interface CanActivateQueryRow {
  session_id: string;
  revoked_at: Date | null;
  expires_at: Date;
  user_id: string;
  email: string;
  full_name: string;
  principal_type: PrincipalType;
  is_active: boolean;
}

export interface CanActivateQueryRow2 {
  id: string;
  status: string;
}

export interface ResolveMemberAuthzQueryRow {
  id: string;
  status: string;
  branch_scope_mode: 'EXPLICIT' | 'ALL_BRANCHES';
}

export interface ResolveMemberAuthzQueryRow2 {
  branch_id: string;
}

export interface ResolveMemberAuthzQueryRow3 {
  branch_id: string | null;
  code: string;
}

export interface ResolveOrgEntitlementsQueryRow {
  status: string;
}

export interface ResolveOrgEntitlementsQueryRow2 {
  feature_code: string;
  entitlement_type: string;
  is_enabled: boolean;
  limit_value: number | null;
}

export interface IsEmailVerifiedQueryRow {
  email_verified_at: Date | null;
}

export interface UserCanCreateOrganizationQueryRow {
  id: string;
  organization_id: string;
}

export interface UserCanCreateOrganizationQueryRow2 {
  one: number;
}
