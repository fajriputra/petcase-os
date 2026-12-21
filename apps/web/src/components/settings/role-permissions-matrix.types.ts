export interface RoleActionPermission {
  readonly code: string;
  readonly label: string;
}

export interface RoleTabPermissionGroup {
  readonly id: string;
  readonly label: string;
  readonly entitlement?: string;
  readonly actions: readonly RoleActionPermission[];
}

export interface RoleMenuPermissionGroup {
  readonly id: string;
  readonly section:
    'Operasional' | 'Klinis & Medis' | 'Bisnis & Pengaturan' | 'Tata Kelola & Lainnya';
  readonly label: string;
  readonly description: string;
  readonly entitlement?: string;
  readonly tabs?: readonly RoleTabPermissionGroup[];
  readonly actions?: readonly RoleActionPermission[];
}
