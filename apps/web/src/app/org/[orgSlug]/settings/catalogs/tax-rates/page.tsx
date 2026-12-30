'use client';

import { useParams } from 'next/navigation';
import { CatalogsPageContent } from '@/components/catalogs/catalogs-page-content';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function CatalogsTaxRatesPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Tarif Pajak"
      description="Atur tarif PPN dan pajak layanan bertanggal efektif agar penagihan faktur tetap akurat."
      permission="finance.tax.read"
    >
      {({ org, activeBranchId, can, hasEntitlement }) => (
        <CatalogsPageContent
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
          can={can}
          hasEntitlement={hasEntitlement}
          section="tax-rates"
        />
      )}
    </WorkspaceShell>
  );
}
