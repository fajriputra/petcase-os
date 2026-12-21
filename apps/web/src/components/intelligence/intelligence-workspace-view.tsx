'use client';

import { WorkspaceShell } from '@/components/workspace-shell';
import { IntelligenceWorkspaceInner } from './intelligence-workspace-inner';

export function IntelligenceWorkspaceView({ orgSlug }: { orgSlug: string }) {
  return (
    <WorkspaceShell
      orgSlug={orgSlug}
      title="Asisten AI, Demand Forecasting & EDI"
      description="Penyusunan draf AI klinis/admin terkendali, peramalan kebutuhan restok otomatis, dan pertukaran EDI pemasok."
      permission="intelligence.read"
    >
      {({ org, activeBranchId, can }) => (
        <IntelligenceWorkspaceInner
          orgId={org.organization_id}
          branchId={activeBranchId}
          canManage={can('intelligence.manage')}
        />
      )}
    </WorkspaceShell>
  );
}
