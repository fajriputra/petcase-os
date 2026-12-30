'use client';

import { useParams } from 'next/navigation';
import { IntegrationsPageContent } from '@/components/integrations/integrations-page-content';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function IntegrationsSettingsPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Integrasi & Otomasi"
      description="Kelola kunci akses pembayaran, nomor WhatsApp bisnis, webhook, dan kampanye re-engagement."
    >
      {({ org, activeBranchId, can, hasEntitlement }) => (
        <IntegrationsPageContent
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
          can={can}
          hasEntitlement={hasEntitlement}
        />
      )}
    </WorkspaceShell>
  );
}
