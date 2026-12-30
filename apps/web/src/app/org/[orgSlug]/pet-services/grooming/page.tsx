'use client';

import { useParams } from 'next/navigation';
import { PetServicesPageContent } from '@/components/pet-services/pet-services-page-content';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function PetServicesGroomingPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Antrean Grooming"
      description="Kelola jadwal, status pengerjaan, dan catatan kondisi awal layanan grooming cabang."
      permission="grooming.manage"
      entitlement="module.grooming"
    >
      {({ org, activeBranchId, can, hasEntitlement }) => (
        <PetServicesPageContent
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
          can={can}
          hasEntitlement={hasEntitlement}
          section="grooming"
        />
      )}
    </WorkspaceShell>
  );
}
