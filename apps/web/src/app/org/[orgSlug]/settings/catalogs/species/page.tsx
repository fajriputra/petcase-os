'use client';

import { useParams } from 'next/navigation';
import { CatalogsPageContent } from '@/components/catalogs/catalogs-page-content';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function CatalogsSpeciesPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Spesies & Ras Hewan"
      description="Referensi spesies dan ras standar yang tersedia saat registrasi pasien hewan baru."
      permission="org.branch.read"
    >
      {({ org, activeBranchId, can, hasEntitlement }) => (
        <CatalogsPageContent
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
          can={can}
          hasEntitlement={hasEntitlement}
          section="species"
        />
      )}
    </WorkspaceShell>
  );
}
