'use client';

import type { AccountingTabId } from './accounting.constants';
import { CoaPanel } from './coa-panel';
import { EfakturPanel } from './efaktur-panel';
import { FinancialReportsPanel } from './financial-reports-panel';
import { JournalsPanel } from './journals-panel';

export function AccountingWorkspaceInner({
  orgId,
  orgName,
  branchId,
  canManage,
  section = 'coa',
}: {
  orgId: string;
  orgName: string;
  branchId: string | undefined;
  canManage: boolean;
  section?: AccountingTabId;
}) {
  return (
    <div className="space-y-6">
      {section === 'coa' && <CoaPanel orgId={orgId} canManage={canManage} />}
      {section === 'journals' && (
        <JournalsPanel orgId={orgId} branchId={branchId} canManage={canManage} />
      )}
      {section === 'reports' && (
        <FinancialReportsPanel orgId={orgId} orgName={orgName} branchId={branchId} />
      )}
      {section === 'efaktur' && (
        <EfakturPanel orgId={orgId} branchId={branchId} canManage={canManage} />
      )}
    </div>
  );
}
