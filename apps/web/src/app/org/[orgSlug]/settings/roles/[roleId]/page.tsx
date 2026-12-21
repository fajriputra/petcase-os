'use client';

import { useParams } from 'next/navigation';
import { RoleDetailView } from '@/components/settings/role-detail-view';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function RoleDetailPage() {
  const params = useParams<{ orgSlug: string; roleId: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Detail peran & hak akses"
      permission="org.role.read"
      description="Tinjau rincian hak akses menu, tab, dan tindakan yang dimiliki peran ini."
    >
      {({ org, can, hasEntitlement }) => (
        <RoleDetailView
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          roleId={params.roleId}
          canManage={can('org.role.manage')}
          hasEntitlement={hasEntitlement}
        />
      )}
    </WorkspaceShell>
  );
}
