'use client';

import { useParams } from 'next/navigation';
import { InventoryPageContent } from '@/components/inventory/inventory-page-content';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function InventoryPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Inventaris & Pengadaan"
      description="Pantau gudang & rak, produk & varian, pengadaan pemasok, mutasi stok, reservasi, transfer, dan stock opname."
      entitlement="module.inventory"
    >
      {({ org, activeBranchId, can, hasEntitlement }) => (
        <InventoryPageContent
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
          can={can}
          hasEntitlement={hasEntitlement}
        />
      )}
    </WorkspaceShell>
  );
}
