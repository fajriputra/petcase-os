'use client';

import { useParams } from 'next/navigation';
import { IntegrationsPageContent } from '@/components/integrations/integrations-page-content';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function IntegrationsCredentialsPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Kunci Integrasi"
      description="Kelola kunci akses pembayaran, email SMTP, dan layanan eksternal organisasi Anda."
      permission="integration.credential.manage"
    >
      {({ org, activeBranchId, can, hasEntitlement }) => (
        <IntegrationsPageContent
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
          can={can}
          hasEntitlement={hasEntitlement}
          section="credentials"
        />
      )}
    </WorkspaceShell>
  );
}
