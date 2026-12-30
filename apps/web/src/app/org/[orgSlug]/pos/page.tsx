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
      wide
      orgSlug={params.orgSlug}
      title="Kasir (POS)"
      permission="pos.sale.execute"
      entitlement="module.pos"
      description="Checkout penjualan ritel & petshop satu-layar lega dengan pemotongan stok atomik, sesi kas, diskon member QR, dan cetak struk termal."
    >
      {({ org, activeBranchId, can, hasEntitlement }) => (
        <div className="space-y-5">
          <div className="space-y-3 print:hidden">
            <PosOfflineBanner orgId={org.organization_id} branchId={activeBranchId} />
            <CashSessionBar
              orgId={org.organization_id}
              branchId={activeBranchId}
              canManage={can('pos.session.manage')}
            />
          </div>
          <PosCheckoutPanel
            orgId={org.organization_id}
            branchId={activeBranchId}
            canUseLoyalty={hasEntitlement('module.loyalty')}
          />
        </div>
      )}
    </WorkspaceShell>
  );
}
