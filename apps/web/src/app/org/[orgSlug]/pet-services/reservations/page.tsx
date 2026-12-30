'use client';

import { useParams } from 'next/navigation';
import { PetServicesPageContent } from '@/components/pet-services/pet-services-page-content';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function PetServicesReservationsPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Reservasi Penitipan"
      description="Kelola daftar reservasi Pet Hotel, verifikasi pembayaran DP, dan proses check-in kamar."
      permission="boarding.manage"
      entitlement="module.boarding"
    >
      {({ org, activeBranchId, can, hasEntitlement }) => (
        <PetServicesPageContent
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
          can={can}
          hasEntitlement={hasEntitlement}
          section="reservations"
        />
      )}
    </WorkspaceShell>
  );
}
