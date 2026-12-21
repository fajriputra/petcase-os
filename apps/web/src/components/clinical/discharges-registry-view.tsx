'use client';

import { WorkspaceShell } from '@/components/workspace-shell';
import { DischargesRegistryInner } from './discharges-registry-inner';

export function DischargesRegistryView({ orgSlug }: { orgSlug: string }) {
  return (
    <WorkspaceShell
      orgSlug={orgSlug}
      title="Ringkasan Pulang Pasien"
      description="Susun dan cetak lembar instruksi perawatan rumah pasca-kunjungan atau rawat inap."
      permission="clinical.document.manage"
    >
      {({ org, activeBranchId }) => (
        <DischargesRegistryInner orgId={org.organization_id} branchId={activeBranchId} />
      )}
    </WorkspaceShell>
  );
}
