'use client';

import { useParams } from 'next/navigation';
import { WorkspaceShell } from '@/components/workspace-shell';
import { FinancePageContent } from '@/components/finance/finance-page-content';

export default function FinancePage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Keuangan & promo"
      description="Kelola faktur tagihan, pembayaran QRIS/tunai, biaya operasional, promo, dan poin loyalitas."
    >
      {({ org, activeBranchId, can, hasEntitlement }) => (
        <FinancePageContent
          orgId={org.organization_id}
          branchId={activeBranchId}
          can={can}
          hasEntitlement={hasEntitlement}
        />
      )}
    </WorkspaceShell>
  );
}
