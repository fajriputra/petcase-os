'use client';

import { ExpensesPanel } from '@/components/finance/expenses-panel';
import {
  FINANCE_SECTION_META,
  type FinanceSectionId,
} from '@/components/finance/finance.constants';
import { InvoicesPanel } from '@/components/finance/invoices-panel';
import { LoyaltyProgramPanel } from '@/components/finance/loyalty-program-panel';
import { VouchersPanel } from '@/components/finance/vouchers-panel';
import { TabAccessDenied } from '@/components/layout/tab-access-denied';
import { matchesPermissionRule } from '@/components/ui/tab-bar.utils';

const FINANCE_SECTION_ORDER: readonly FinanceSectionId[] = [
  'invoices',
  'expenses',
  'vouchers',
  'loyalty',
];

function isSectionAuthorized(
  sectionId: FinanceSectionId,
  can: (p: string) => boolean,
  hasEntitlement?: (featureCode: string | undefined) => boolean,
): boolean {
  const meta = FINANCE_SECTION_META[sectionId];
  const permOk = matchesPermissionRule(meta.permission, can);
  const entOk = hasEntitlement ? hasEntitlement(meta.entitlement) : true;
  return permOk && entOk;
}

export function FinancePageContent({
  orgId,
  branchId,
  can,
  hasEntitlement,
  section,
}: {
  orgId: string;
  branchId: string | undefined;
  can: (p: string) => boolean;
  hasEntitlement?: (featureCode: string | undefined) => boolean;
  section?: FinanceSectionId;
}) {
  const activeSection = section
    ? isSectionAuthorized(section, can, hasEntitlement)
      ? section
      : null
    : (FINANCE_SECTION_ORDER.find((id) => isSectionAuthorized(id, can, hasEntitlement)) ?? null);

  if (!activeSection) return <TabAccessDenied />;

  return (
    <div className="space-y-6">
      {activeSection === 'invoices' && (
        <InvoicesPanel
          orgId={orgId}
          branchId={branchId}
          canManage={can('finance.invoice.manage')}
          canVoid={can('finance.invoice.void')}
          canRecordPayment={can('finance.payment.record')}
        />
      )}
      {activeSection === 'expenses' && (
        <ExpensesPanel
          orgId={orgId}
          branchId={branchId}
          canManage={can('finance.payment.record')}
        />
      )}
      {activeSection === 'vouchers' && (
        <VouchersPanel orgId={orgId} canManageVoucher={can('promo.voucher.manage')} />
      )}
      {activeSection === 'loyalty' && (
        <LoyaltyProgramPanel orgId={orgId} canManageLoyalty={can('loyalty.manage')} />
      )}
    </div>
  );
}
