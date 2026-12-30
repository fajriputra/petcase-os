'use client';

import { useParams } from 'next/navigation';
import { IntegrationsPageContent } from '@/components/integrations/integrations-page-content';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function IntegrationsWebhooksPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Notifikasi Webhook"
      description="Kelola alamat tujuan webhook untuk menyinkronkan event transaksi ke sistem eksternal."
      permission="integration.webhook.manage"
      entitlement="module.webhooks"
    >
      {({ org, activeBranchId, can, hasEntitlement }) => (
        <IntegrationsPageContent
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
          can={can}
          hasEntitlement={hasEntitlement}
          section="webhooks"
        />
      )}
    </WorkspaceShell>
  );
}
