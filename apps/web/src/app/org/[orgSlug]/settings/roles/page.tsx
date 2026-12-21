'use client';

import { useParams } from 'next/navigation';
import { WorkspaceShell } from '@/components/workspace-shell';
import { businessEntityLabel } from '@/lib/format';
import { RolesPageContent } from '@/components/settings/roles-page-content';

export default function OrgRolesSettingsPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Peran & izin"
      permission="org.role.read"
      description={(label) =>
        `Daftar peran sistem bawaan serta peran kustom untuk pengaturan hak akses ${label.toLowerCase()}.`
      }
    >
      {({ org, can, hasEntitlement }) => (
        <RolesPageContent
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          entityLabel={businessEntityLabel(org.business_type)}
          canManage={can('org.role.manage')}
          hasEntitlement={hasEntitlement}
        />
      )}
    </WorkspaceShell>
  );
}
