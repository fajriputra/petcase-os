'use client';

import { useParams } from 'next/navigation';
import { InventorySectionContent } from '@/components/inventory/inventory-page-content';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function InventoryLocationsPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Lokasi Rak & Bin"
      description="Kelola nomor rak, lemari obat, dan pendingin penyimpanan pada setiap gudang."
      permission={['inventory.stock.read', 'inventory.warehouse.manage']}
      entitlement="module.inventory"
    >
      {({ org, activeBranchId, can }) => (
        <InventorySectionContent
          section="locations"
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
          can={can}
        />
      )}
    </WorkspaceShell>
  );
}
