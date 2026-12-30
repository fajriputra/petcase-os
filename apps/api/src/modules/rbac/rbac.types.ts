export interface PermissionCatalogItem {
  id: string;
  code: string;
  module_code: string;
  description: string | null;
}

export interface RoleView {
  id: string;
  code: string;
  name: string;
  description: string | null;
  is_system: boolean;
  member_count: number;
  permission_codes: string[];
  created_at?: string;
}

export interface MembershipRoleAssignmentView {
  role_id: string;
  role_code: string;
  role_name: string;
  branch_id: string | null;
}

export interface MembershipView {
  id: string;
  user_id: string;
  email: string;
  full_name: string;
  phone: string | null;
  status: string;
  branch_scope_mode: 'EXPLICIT' | 'ALL_BRANCHES';
  branch_ids: string[];
  role_assignments: MembershipRoleAssignmentView[];
  joined_at: string | null;
  created_at: string;
}

export interface SeedSystemRolesInTxQueryRow {
  id: string;
  code: string;
}

export interface SeedSystemRolesInTxQueryRow2 {
  id: string;
}

export interface ListRolesQueryRow {
  id: string;
  code: string;
  name: string;
  description: string | null;
  is_system: boolean;
  member_count: number;
  created_at: Date;
}

export interface ListRolesQueryRow2 {
  role_id: string;
  code: string;
}

export interface CreateRoleQueryRow {
  id: string;
  created_at: Date;
}

export interface UpdateRoleQueryRow {
  id: string;
  code: string;
  name: string;
  description: string | null;
  is_system: boolean;
}

export interface UpdateRoleQueryRow2 {
  membership_id: string;
}

export interface UpdateRoleQueryRow3 {
  code: string;
}

export interface ListMembershipsQueryRow {
  id: string;
  user_id: string;
  email: string;
  full_name: string;
  phone: string | null;
  status: string;
  branch_scope_mode: 'EXPLICIT' | 'ALL_BRANCHES';
  joined_at: Date | null;
  created_at: Date;
}

export interface ListMembershipsQueryRow2 {
  membership_id: string;
  branch_id: string;
}

export interface ListMembershipsQueryRow3 {
  membership_id: string;
  role_id: string;
  role_code: string;
  role_name: string;
  branch_id: string | null;
}

export interface InviteMemberQueryRow {
  limit_value: number | null;
  is_enabled: boolean;
}

export interface InviteMemberQueryRow2 {
  count: string;
}

export interface InviteMemberQueryRow3 {
  id: string;
  status: string;
  created_at: Date;
}

export interface InviteMemberQueryRow4 {
  name: string;
}

export interface UpdateMembershipQueryRow {
  id: string;
  user_id: string;
  status: string;
  branch_scope_mode: 'EXPLICIT' | 'ALL_BRANCHES';
}

export interface UpdateMembershipQueryRow2 {
  id: string;
  user_id: string;
  status: string;
  branch_scope_mode: string;
}

export interface ListPermissionsQueryRow {
  id: string;
  code: string;
  module_code: string;
  description: string | null;
}

export interface InviteMemberQueryRow5 {
  id: string;
  password_hash: string | null;
  principal_type: string;
}

export interface InviteMemberQueryRow6 {
  id: string;
}

export interface RoleIdCodeRow {
  id: string;
  code: string;
}

export interface RoleMemberCountRow {
  count: number;
}

export interface MembershipForRoleUpdateRow {
  id: string;
  user_id: string;
  status: string;
  branch_scope_mode: 'EXPLICIT' | 'ALL_BRANCHES';
}

export interface MembershipBranchIdRow {
  branch_id: string;
}

export interface MembershipForResendInviteRow {
  id: string;
  user_id: string;
  status: string;
  email: string;
  full_name: string;
  password_hash: string | null;
  organization_name: string;
}
