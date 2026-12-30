'use client';

import { useParams } from 'next/navigation';
import { GOVERNANCE_SECTION_META } from '@/components/governance/governance.constants';
import { GovernancePageContent } from '@/components/governance/governance-page-content';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function GovernanceProtocolsPage() {
  const params = useParams<{ orgSlug: string }>();
  const meta = GOVERNANCE_SECTION_META.protocols;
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
          section="protocols"
        />
      )}
    </WorkspaceShell>
  );
}
