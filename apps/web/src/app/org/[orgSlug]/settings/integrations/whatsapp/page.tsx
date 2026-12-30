'use client';

import { useParams } from 'next/navigation';
import { IntegrationsPageContent } from '@/components/integrations/integrations-page-content';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function IntegrationsWhatsappPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="WhatsApp Bisnis"
      description="Hubungkan nomor WhatsApp bisnis (Cloud API / Scan QR) serta atur proteksi anti-blokir."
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
          section="whatsapp"
        />
      )}
    </WorkspaceShell>
  );
}
