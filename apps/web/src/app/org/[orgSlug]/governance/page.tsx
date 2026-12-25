'use client';

import { useParams } from 'next/navigation';
import { WorkspaceShell } from '@/components/workspace-shell';
import { GovernancePageContent } from '@/components/governance/governance-page-content';

export default function GovernancePage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Tata Kelola & Kepatuhan"
      description="Kelola persetujuan berjenjang, SOP internal, laporan insiden, serta riwayat akses rekam medis."
    >
      {({ org, activeBranchId, can, hasEntitlement }) => (
        <GovernancePageContent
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
