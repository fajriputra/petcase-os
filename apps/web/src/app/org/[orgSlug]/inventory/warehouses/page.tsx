'use client';

import { useParams } from 'next/navigation';
import { InventorySectionContent } from '@/components/inventory/inventory-page-content';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function InventoryWarehousesPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Daftar Gudang"
      description="Kelola gudang cabang, gudang farmasi, stok bangsal, dan gudang pusat multi-cabang."
      permission={['inventory.stock.read', 'inventory.warehouse.manage']}
      entitlement="module.inventory"
    >
      {({ org, activeBranchId, can }) => (
        <InventorySectionContent
          section="warehouses"
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
          can={can}
        />
      )}
    </WorkspaceShell>
  );
}
