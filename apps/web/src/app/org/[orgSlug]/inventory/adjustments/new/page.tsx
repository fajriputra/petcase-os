'use client';

import { useParams } from 'next/navigation';
import { StockAdjustmentForm } from '@/components/inventory/stock-adjustment-form';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function NewStockAdjustmentPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Penyesuaian stok"
      permission="inventory.movement.adjust"
      description="Catat saldo awal, penyesuaian, barang rusak, atau pengembalian stok pada gudang."
    >
      {({ org, activeBranchId }) => (
        <StockAdjustmentForm
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
        />
      )}
    </WorkspaceShell>
  );
}
