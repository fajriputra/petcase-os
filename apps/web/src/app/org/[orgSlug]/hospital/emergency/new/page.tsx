'use client';

import { useParams } from 'next/navigation';
import { EmergencyCreateForm } from '@/components/hospital/emergency-create-form';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function NewEmergencyCasePage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Catat kasus IGD"
      permission="hospital.admission.manage"
      description="Tambahkan catatan kasus gawat darurat dan tingkat prioritas pasien."
    >
      {({ org, activeBranchId }) => (
        <EmergencyCreateForm
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
        />
      )}
    </WorkspaceShell>
  );
}
