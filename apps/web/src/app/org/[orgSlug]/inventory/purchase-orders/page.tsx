'use client';

import { useParams } from 'next/navigation';
import { InventorySectionContent } from '@/components/inventory/inventory-page-content';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function InventoryPurchaseOrdersPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Purchase Order (PO) & Terima Barang"
      description="Buat pesanan pembelian (PO), setujui pengadaan, dan terima barang (GRN) lengkap dengan batch & kedaluwarsa."
      permission={['procurement.po.manage', 'procurement.po.approve', 'procurement.receive']}
      entitlement="module.procurement"
    >
      {({ org, activeBranchId, can }) => (
        <InventorySectionContent
          section="purchase-orders"
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
          can={can}
        />
      )}
    </WorkspaceShell>
  );
}
