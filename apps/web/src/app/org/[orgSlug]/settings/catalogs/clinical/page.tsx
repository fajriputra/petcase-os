'use client';

import { useParams } from 'next/navigation';
import { CatalogsPageContent } from '@/components/catalogs/catalogs-page-content';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function CatalogsClinicalPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Katalog Diagnosis"
      description="Kelola katalog istilah diagnosis terstandar untuk rekam medis."
      permission="clinical.catalog.read"
      entitlement="module.clinical"
    >
      {({ org, activeBranchId, can, hasEntitlement }) => (
        <CatalogsPageContent
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
          currencyCode={org.currency_code}
          can={can}
          hasEntitlement={hasEntitlement}
          section="diagnoses"
        />
      )}
    </WorkspaceShell>
  );
}
