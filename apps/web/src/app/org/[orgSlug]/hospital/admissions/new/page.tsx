'use client';

import { useParams } from 'next/navigation';
import { AdmissionCreateForm } from '@/components/hospital/admission-create-form';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function NewHospitalAdmissionPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Pendaftaran rawat inap"
      permission="hospital.admission.manage"
      description="Daftarkan pasien hewan ke bangsal rawat inap cabang aktif."
    >
      {({ org, activeBranchId }) => (
        <AdmissionCreateForm
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
        />
      )}
    </WorkspaceShell>
  );
}
