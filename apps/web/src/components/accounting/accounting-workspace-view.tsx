'use client';

import { WorkspaceShell } from '@/components/workspace-shell';
import { AccountingWorkspaceInner } from './accounting-workspace-inner';

export function AccountingWorkspaceView({ orgSlug }: { orgSlug: string }) {
  return (
    <WorkspaceShell
      orgSlug={orgSlug}
      title="Akuntansi Buku Besar & e-Faktur"
      description="Bagan Akun (COA), Jurnal Double-Entry immutable, Neraca Saldo, Laba Rugi, Neraca, dan ekspor CSV e-Faktur DJP."
      permission="accounting.read"
    >
      {({ org, activeBranchId, can }) => (
        <AccountingWorkspaceInner
          orgId={org.organization_id}
          branchId={activeBranchId}
          canManage={can('accounting.manage')}
        />
      )}
    </WorkspaceShell>
  );
}
