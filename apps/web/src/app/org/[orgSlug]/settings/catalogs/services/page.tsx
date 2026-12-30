'use client';

import { useParams } from 'next/navigation';
import { CatalogsPageContent } from '@/components/catalogs/catalogs-page-content';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function CatalogsServicesPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Katalog Layanan"
      description="Kelola daftar layanan konsultasi, vaksinasi, grooming, boarding, dan tarif standar."
      permission="scheduling.catalog.read"
    >
      {({ org, activeBranchId, can, hasEntitlement }) => (
        <CatalogsPageContent
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
          currencyCode={org.currency_code}
          can={can}
          hasEntitlement={hasEntitlement}
          section="services"
        />
      )}
    </WorkspaceShell>
  );
}
