'use client';

import { WorkspaceShell } from '@/components/workspace-shell';
import { ReferralsRegistryInner } from './referrals-registry-inner';

export function ReferralsRegistryView({ orgSlug }: { orgSlug: string }) {
  return (
    <WorkspaceShell
      orgSlug={orgSlug}
      title="Surat Rujukan Klinis"
      description="Kelola dan cetak surat rujukan veteriner antar-cabang maupun ke rumah sakit rujukan."
      permission="clinical.document.manage"
    >
      {({ org, activeBranchId }) => (
        <ReferralsRegistryInner orgId={org.organization_id} branchId={activeBranchId} />
      )}
    </WorkspaceShell>
  );
}
