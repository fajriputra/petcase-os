'use client';

import { WorkspaceShell } from '@/components/workspace-shell';
import { ReferralsRegistryInner } from './referrals-registry-inner';

export function ReferralsRegistryView({ orgSlug }: { orgSlug: string }) {
  return (
    <WorkspaceShell
      orgSlug={orgSlug}
      title="Surat Rujukan Klinis"
      description="Kelola dan cetak surat rujukan veteriner antar-cabang maupun ke rumah sakit rujukan."
      permission={['clinical.document.manage', 'clinical.encounter.read']}
    >
      {({ org, activeBranchId, can }) => (
        <ReferralsRegistryInner
          orgId={org.organization_id}
          orgSlug={orgSlug}
          orgName={org.name}
          branchId={activeBranchId}
          activeBranchName={org.branches.find((b) => b.id === activeBranchId)?.name}
          canManage={can('clinical.document.manage')}
        />
      )}
    </WorkspaceShell>
  );
}
