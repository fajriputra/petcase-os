'use client';

import { useParams } from 'next/navigation';
import { WardCreateForm } from '@/components/hospital/ward-create-form';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function NewHospitalWardPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Bangsal rawat inap baru"
      permission="hospital.facility.manage"
      description="Tambahkan bangsal baru untuk menampung ruang dan tempat tidur rawat inap."
    >
      {({ org, activeBranchId }) => (
        <WardCreateForm
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
        />
      )}
    </WorkspaceShell>
  );
}
