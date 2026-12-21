'use client';

import { ExpensesPanel } from '@/components/finance/expenses-panel';
import { FINANCE_TABS } from '@/components/finance/finance.constants';
import { InvoicesPanel } from '@/components/finance/invoices-panel';
import { PromoLoyaltyPanel } from '@/components/finance/promo-loyalty-panel';
import { TabAccessDenied } from '@/components/layout/tab-access-denied';
import { TabBar } from '@/components/ui/tab-bar';
import { useAuthorizedTabs } from '@/components/ui/tab-bar.utils';

export function FinancePageContent({
  orgId,
  branchId,
  can,
  hasEntitlement,
}: {
  orgId: string;
  branchId: string | undefined;
  can: (p: string) => boolean;
  hasEntitlement?: (featureCode: string | undefined) => boolean;
}) {
  const { visibleTabs, activeTab, setActiveTab } = useAuthorizedTabs(
    FINANCE_TABS,
    can,
    hasEntitlement,
  );

  if (!activeTab) return <TabAccessDenied />;

  return (
    <div className="space-y-6">
      <TabBar tabs={visibleTabs} activeTab={activeTab} onChange={setActiveTab} />

      {activeTab === 'invoices' && (
        <InvoicesPanel
          orgId={orgId}
          branchId={branchId}
          canManage={can('finance.invoice.manage')}
          canVoid={can('finance.invoice.void')}
        />
      )}
      {activeTab === 'expenses' && (
        <ExpensesPanel
          orgId={orgId}
          branchId={branchId}
          canManage={can('finance.payment.record')}
        />
      )}
      {activeTab === 'promo-loyalty' && (
        <PromoLoyaltyPanel
          orgId={orgId}
          canManageVoucher={can('promo.voucher.manage')}
          canManageLoyalty={can('loyalty.manage')}
        />
      )}
    </div>
  );
}
