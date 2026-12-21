'use client';

import { useParams } from 'next/navigation';
import { RoleEditForm } from '@/components/settings/role-edit-form';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function EditRolePage() {
  const params = useParams<{ orgSlug: string; roleId: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Ubah peran & hak akses"
      permission="org.role.manage"
      description="Sesuaikan nama peran serta hak akses per menu dan tab khusus untuk bisnis Anda."
    >
      {({ org, can, hasEntitlement }) => (
        <RoleEditForm
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          roleId={params.roleId}
          can={can}
          hasEntitlement={hasEntitlement}
        />
      )}
    </WorkspaceShell>
  );
}
