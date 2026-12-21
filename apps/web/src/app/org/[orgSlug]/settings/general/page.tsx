'use client';

import { useParams } from 'next/navigation';
import { WorkspaceShell } from '@/components/workspace-shell';
import { businessEntityLabel } from '@/lib/format';
import { GeneralSettingsPageContent } from '@/components/settings/general-settings-page-content';

export default function OrgGeneralSettingsPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Profil & lokalisasi"
      permission="org.settings.read"
      description={(label) =>
        `Kelola nama ${label.toLowerCase()}, kebijakan opname stok buta, dan status perpajakan.`
      }
    >
      {({ org, can }) => (
        <GeneralSettingsPageContent
          orgId={org.organization_id}
          entityLabel={businessEntityLabel(org.business_type)}
          canEdit={can('org.settings.update')}
        />
      )}
    </WorkspaceShell>
  );
}
