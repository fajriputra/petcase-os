'use client';

import { notFound, useParams } from 'next/navigation';
import {
  GOVERNANCE_SECTION_META,
  type GovernanceTabId,
} from '@/components/governance/governance.constants';
import { GovernancePageContent } from '@/components/governance/governance-page-content';
import { WorkspaceShell } from '@/components/workspace-shell';

function isGovernanceSection(value: string): value is GovernanceTabId {
  return value in GOVERNANCE_SECTION_META;
}

export default function GovernanceSectionPage() {
  const params = useParams<{ orgSlug: string; section: string }>();
  if (!isGovernanceSection(params.section)) {
    notFound();
  }

  const meta = GOVERNANCE_SECTION_META[params.section];

  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title={meta.title}
      description={meta.description}
      permission={meta.permission}
      entitlement={meta.entitlement}
    >
      {({ org, user, activeBranchId, can, hasEntitlement }) => (
        <GovernancePageContent
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
          branches={org.branches}
          currentUserId={user?.id}
          can={can}
          hasEntitlement={hasEntitlement}
          section={params.section as GovernanceTabId}
        />
      )}
    </WorkspaceShell>
  );
}
