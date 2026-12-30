'use client';

import { WorkspaceShell } from '@/components/workspace-shell';
import { ACCOUNTING_SECTION_META, type AccountingTabId } from './accounting.constants';
import { AccountingWorkspaceInner } from './accounting-workspace-inner';

export function AccountingWorkspaceView({
  orgSlug,
  section = 'coa',
}: {
  orgSlug: string;
  section?: AccountingTabId;
}) {
  const meta = ACCOUNTING_SECTION_META[section];

  return (
    <WorkspaceShell
      orgSlug={orgSlug}
      title={meta.title}
      description={meta.description}
      permission="accounting.read"
      entitlement="module.hospital"
    >
      {({ org, activeBranchId, can }) => (
        <AccountingWorkspaceInner
          orgId={org.organization_id}
          orgName={org.name}
          branchId={activeBranchId}
          canManage={can('accounting.manage')}
          section={section}
        />
      )}
    </WorkspaceShell>
  );
}
