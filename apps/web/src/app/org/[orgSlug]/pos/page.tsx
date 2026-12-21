'use client';

import { useParams } from 'next/navigation';
import { CashSessionBar } from '@/components/finance/cash-session-bar';
import { PosCheckoutPanel } from '@/components/finance/pos-checkout-panel';
import { PosOfflineBanner } from '@/components/pos/pos-offline-banner';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function PosPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Kasir (POS)"
      permission="pos.sale.execute"
      description="Checkout penjualan ritel/petshop dengan pemotongan stok atomik, sesi kas, voucher, dan cetak struk."
    >
      {({ org, activeBranchId, can }) => (
        <div className="space-y-5">
          <PosOfflineBanner orgId={org.organization_id} branchId={activeBranchId} />
          <CashSessionBar
            orgId={org.organization_id}
            branchId={activeBranchId}
            canManage={can('pos.session.manage')}
          />
          <PosCheckoutPanel orgId={org.organization_id} branchId={activeBranchId} />
        </div>
      )}
    </WorkspaceShell>
  );
}
