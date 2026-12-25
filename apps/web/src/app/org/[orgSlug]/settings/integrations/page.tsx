'use client';

import { useParams } from 'next/navigation';
import { WorkspaceShell } from '@/components/workspace-shell';
import { IntegrationsPageContent } from '@/components/integrations/integrations-page-content';
import { ReengagementPanel } from '@/components/integrations/reengagement-panel';

export default function IntegrationsSettingsPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Integrasi & Koneksi"
      description="Kelola kunci akses pembayaran, nomor WhatsApp bisnis, dan notifikasi otomatis ke sistem lain."
    >
      {({ org, activeBranchId, can, hasEntitlement }) => (
        <div className="space-y-6">
          <IntegrationsPageContent
            orgId={org.organization_id}
            orgSlug={params.orgSlug}
            can={can}
            hasEntitlement={hasEntitlement}
          />
          {can('integration.whatsapp.manage') && hasEntitlement('module.whatsapp') && (
            <ReengagementPanel orgId={org.organization_id} branchId={activeBranchId} />
          )}
        </div>
      )}
    </WorkspaceShell>
  );
}
