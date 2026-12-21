'use client';

import { WorkspaceShell } from '@/components/workspace-shell';
import { PosSalesHistoryInner } from './pos-sales-history-inner';

export function PosSalesHistoryView({ orgSlug }: { orgSlug: string }) {
  return (
    <WorkspaceShell
      orgSlug={orgSlug}
      title="Riwayat Penjualan POS"
      description="Tinjau transaksi kasir, status pelunasan faktur, dan cetak ulang struk pelanggan."
      permission="pos.sale.execute"
    >
      {({ org, activeBranchId }) => (
        <PosSalesHistoryInner orgId={org.organization_id} branchId={activeBranchId} />
      )}
    </WorkspaceShell>
  );
}
