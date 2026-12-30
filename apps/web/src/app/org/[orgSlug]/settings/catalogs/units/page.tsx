'use client';

import { useParams } from 'next/navigation';
import { CatalogsPageContent } from '@/components/catalogs/catalogs-page-content';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function CatalogsUnitsPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Satuan Ukuran"
      description="Kelola satuan ukuran inventaris seperti PCS, BOX, TAB, ML, VIAL, dan KG."
      permission="inventory.catalog.read"
    >
      {({ org, activeBranchId, can, hasEntitlement }) => (
        <CatalogsPageContent
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
          currencyCode={org.currency_code}
          can={can}
          hasEntitlement={hasEntitlement}
          section="units"
        />
      )}
    </WorkspaceShell>
  );
}
