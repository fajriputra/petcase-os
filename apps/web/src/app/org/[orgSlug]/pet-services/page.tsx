'use client';

import { useParams } from 'next/navigation';
import { WorkspaceShell } from '@/components/workspace-shell';
import { PetServicesPageContent } from '@/components/pet-services/pet-services-page-content';

export default function PetServicesPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Grooming & Penitipan"
      description="Kelola antrean layanan grooming dan kamar penitipan hewan pada cabang Anda."
    >
      {({ org, activeBranchId, can, hasEntitlement }) => (
        <PetServicesPageContent
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
          can={can}
          hasEntitlement={hasEntitlement}
        />
      )}
    </WorkspaceShell>
  );
}
