'use client';

import { useParams } from 'next/navigation';
import { InventorySectionContent } from '@/components/inventory/inventory-page-content';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function InventoryProductsPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Produk & Varian"
      description="Kelola katalog produk ritel, obat veteriner, bahan habis pakai, dan pelacakan batch/kedaluwarsa."
      permission={['inventory.catalog.read', 'inventory.stock.read']}
      entitlement="module.inventory"
    >
      {({ org, activeBranchId, can }) => (
        <InventorySectionContent
          section="products"
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
          can={can}
        />
      )}
    </WorkspaceShell>
  );
}
