'use client';

import { useParams } from 'next/navigation';
import { RoleCreateForm } from '@/components/settings/role-create-form';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function NewRolePage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Buat peran kustom"
      permission="org.role.manage"
      description="Definisikan peran kustom dan pilih izin sesuai tugas tim Anda."
    >
      {({ org, can, hasEntitlement }) => (
        <RoleCreateForm
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          can={can}
          hasEntitlement={hasEntitlement}
        />
      )}
    </WorkspaceShell>
  );
}
