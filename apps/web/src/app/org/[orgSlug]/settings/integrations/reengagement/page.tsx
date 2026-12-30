'use client';

import { useParams } from 'next/navigation';
import { IntegrationsPageContent } from '@/components/integrations/integrations-page-content';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function IntegrationsReengagementPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Kampanye Re-engagement"
      description="Atur jadwal sapaan WA otomatis harian dan kirim pengingat manual untuk pelanggan lama."
      permission="integration.whatsapp.manage"
      entitlement="module.whatsapp"
    >
      {({ org, activeBranchId, can, hasEntitlement }) => (
        <IntegrationsPageContent
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
          can={can}
          hasEntitlement={hasEntitlement}
          section="reengagement"
        />
      )}
    </WorkspaceShell>
  );
}
