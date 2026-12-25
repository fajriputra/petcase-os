'use client';

import { useParams } from 'next/navigation';
import { BoardingReservationCreateForm } from '@/components/pet-services/boarding-reservation-create-form';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function NewBoardingReservationPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Reservasi penitipan baru"
      permission="boarding.manage"
      entitlement="module.boarding"
      description="Jadwalkan rencana menginap pasien hewan pada cabang aktif."
    >
      {({ org, activeBranchId }) => (
        <BoardingReservationCreateForm
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
        />
      )}
    </WorkspaceShell>
  );
}
