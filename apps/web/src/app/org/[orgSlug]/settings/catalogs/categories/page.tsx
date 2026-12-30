'use client';

import { useParams } from 'next/navigation';
import { CatalogsPageContent } from '@/components/catalogs/catalogs-page-content';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function CatalogsCategoriesPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Kategori Produk"
      description="Kelola pengelompokan makanan, obat, aksesori, dan barang habis pakai seluruh cabang."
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
          section="categories"
        />
      )}
    </WorkspaceShell>
  );
}
