'use client';

import { useParams } from 'next/navigation';
import { GroomingCreateForm } from '@/components/pet-services/grooming-create-form';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function NewGroomingBookingPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Jadwalkan grooming"
      permission="grooming.manage"
      entitlement="module.grooming"
      description="Tambahkan jadwal grooming baru untuk pasien hewan di cabang aktif."
    >
      {({ org, activeBranchId }) => (
        <GroomingCreateForm
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
        />
      )}
    </WorkspaceShell>
  );
}
