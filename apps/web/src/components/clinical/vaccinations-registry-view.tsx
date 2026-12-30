'use client';

import { WorkspaceShell } from '@/components/workspace-shell';
import { VaccinationsRegistryInner } from './vaccinations-registry-inner';

export function VaccinationsRegistryView({ orgSlug }: { orgSlug: string }) {
  return (
    <WorkspaceShell
      orgSlug={orgSlug}
      title="Vaksinasi & Kartu Vaksin"
      description="Catat vaksinasi pasien, jadwalkan pengingat booster, dan cetak kartu vaksinasi."
      permission={['clinical.vaccination.manage', 'clinical.encounter.read']}
    >
      {({ org, activeBranchId, can }) => (
        <VaccinationsRegistryInner
          orgId={org.organization_id}
          orgSlug={orgSlug}
          orgName={org.name}
          branchId={activeBranchId}
          activeBranchName={org.branches.find((b) => b.id === activeBranchId)?.name}
          canManage={can('clinical.vaccination.manage')}
        />
      )}
    </WorkspaceShell>
  );
}
