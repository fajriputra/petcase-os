'use client';

import { useParams } from 'next/navigation';
import { PetServicesPageContent } from '@/components/pet-services/pet-services-page-content';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function PetServicesBoardingRoomsPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Kamar & Zona Penitipan"
      description="Kelola Zona / Ruang Penitipan beserta unit kamar, kapasitas maksimal, tarif harian, dan ketersediaan cabang."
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
          section="boarding-rooms"
        />
      )}
    </WorkspaceShell>
  );
}
