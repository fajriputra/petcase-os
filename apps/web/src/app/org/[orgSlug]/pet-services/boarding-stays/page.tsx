'use client';

import { useParams } from 'next/navigation';
import { PetServicesPageContent } from '@/components/pet-services/pet-services-page-content';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function PetServicesBoardingStaysPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Hewan Sedang Menginap"
      description="Pantau tamu penitipan yang sedang menginap, catat laporan & foto harian, serta selesaikan check-out dan faktur."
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
          section="boarding-stays"
        />
      )}
    </WorkspaceShell>
  );
}
