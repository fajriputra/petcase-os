'use client';

import { useParams } from 'next/navigation';
import { InventorySectionContent } from '@/components/inventory/inventory-page-content';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function InventorySupplierReturnsPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Retur Pemasok (RTV)"
      description="Catat pengembalian barang rusak atau mendekati kedaluwarsa ke pemasok dan potong stok secara atomik."
      permission="procurement.receive"
      entitlement="module.procurement"
    >
      {({ org, activeBranchId, can }) => (
        <InventorySectionContent
          section="supplier-returns"
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
          can={can}
        />
      )}
    </WorkspaceShell>
  );
}
