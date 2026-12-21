'use client';

import { WorkspaceShell } from '@/components/workspace-shell';
import { VaccinationsRegistryInner } from './vaccinations-registry-inner';

export function VaccinationsRegistryView({ orgSlug }: { orgSlug: string }) {
  return (
    <WorkspaceShell
      orgSlug={orgSlug}
      title="Vaksinasi & Kartu Vaksin"
      description="Catat vaksinasi pasien, jadwalkan pengingat booster, dan cetak kartu vaksinasi."
      permission="clinical.vaccination.manage"
    >
      {({ org, activeBranchId }) => (
        <VaccinationsRegistryInner orgId={org.organization_id} branchId={activeBranchId} />
      )}
    </WorkspaceShell>
  );
}
