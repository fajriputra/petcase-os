'use client';

import { WorkspaceShell } from '@/components/workspace-shell';
import { INTELLIGENCE_SECTION_META, type IntelligenceTabId } from './intelligence.constants';
import { IntelligenceWorkspaceInner } from './intelligence-workspace-inner';

export function IntelligenceWorkspaceView({
  orgSlug,
  section = 'ai',
}: {
  orgSlug: string;
  section?: IntelligenceTabId;
}) {
  const meta = INTELLIGENCE_SECTION_META[section];

  return (
    <WorkspaceShell
      orgSlug={orgSlug}
      title={meta.title}
      description={meta.description}
      permission="intelligence.read"
      entitlement="module.hospital"
    >
      {({ org, activeBranchId, can }) => (
        <IntelligenceWorkspaceInner
          orgId={org.organization_id}
          orgSlug={orgSlug}
          branchId={activeBranchId}
          canManage={can('intelligence.manage')}
          section={section}
        />
      )}
    </WorkspaceShell>
  );
}
