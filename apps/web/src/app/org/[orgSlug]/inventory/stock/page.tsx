'use client';

import { useParams } from 'next/navigation';
import { InventorySectionContent } from '@/components/inventory/inventory-page-content';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function InventoryStockPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Saldo Stok"
      description="Pantau saldo stok gudang real-time per produk, varian, dan batch serta lakukan penyesuaian stok."
      permission="inventory.stock.read"
      entitlement="module.inventory"
    >
      {({ org, activeBranchId, can }) => (
        <InventorySectionContent
          section="stock"
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
          can={can}
        />
      )}
    </WorkspaceShell>
  );
}
