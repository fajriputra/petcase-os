'use client';

import { useParams } from 'next/navigation';
import { BoardingRoomCreateForm } from '@/components/pet-services/boarding-room-create-form';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function NewBoardingRoomPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Tambah kamar penitipan"
      permission="boarding.manage"
      entitlement="module.boarding"
      description="Tambahkan ruang penitipan hewan baru beserta tarif hariannya."
    >
      {({ org, activeBranchId }) => (
        <BoardingRoomCreateForm
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
        />
      )}
    </WorkspaceShell>
  );
}
