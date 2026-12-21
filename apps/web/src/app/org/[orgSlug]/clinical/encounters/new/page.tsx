'use client';

import { useParams } from 'next/navigation';
import { EncounterCreateForm } from '@/components/clinical/encounter-create-form';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function NewClinicalEncounterPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Kunjungan klinis baru"
      permission="clinical.encounter.draft"
      description="Buka catatan pemeriksaan medis baru untuk pasien hewan di cabang aktif."
    >
      {({ org, activeBranchId }) => (
        <EncounterCreateForm
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
        />
      )}
    </WorkspaceShell>
  );
}
