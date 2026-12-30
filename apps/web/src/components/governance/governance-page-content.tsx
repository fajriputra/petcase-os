'use client';

import { ApprovalsPanel } from '@/components/governance/approvals-panel';
import { ClinicalIncidentsPanel } from '@/components/governance/clinical-incidents-panel';
import { ClinicalProtocolsPanel } from '@/components/governance/clinical-protocols-panel';
import {
  GOVERNANCE_TABS,
  type GovernanceTabId,
} from '@/components/governance/governance.constants';
import type { GovernanceBranchOption } from '@/components/governance/governance.types';
import { MedicalAccessLogsPanel } from '@/components/governance/medical-access-logs-panel';
import { TabAccessDenied } from '@/components/layout/tab-access-denied';
import { filterAuthorizedTabs } from '@/components/ui/tab-bar.utils';

export function GovernancePageContent({
  orgId,
  orgSlug,
  branchId,
  branches = [],
  currentUserId,
  can,
  hasEntitlement,
  section,
}: {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  branches?: readonly GovernanceBranchOption[];
  currentUserId?: string;
  can: (p: string) => boolean;
  hasEntitlement?: (featureCode: string | undefined) => boolean;
  section?: GovernanceTabId;
}) {
  const authorizedTabs = filterAuthorizedTabs(GOVERNANCE_TABS, can, hasEntitlement);
  const activeSection = section
    ? authorizedTabs.some((t) => t.id === section)
      ? section
      : null
    : (authorizedTabs[0]?.id ?? null);

  if (!activeSection) return <TabAccessDenied />;

  return (
    <div className="space-y-6">
      {activeSection === 'approvals' && (
        <ApprovalsPanel
          orgId={orgId}
          currentUserId={currentUserId}
          canAct={can('governance.approval.act')}
          canConfigure={can('governance.approval.configure')}
        />
      )}
      {activeSection === 'protocols' && (
        <ClinicalProtocolsPanel
          orgId={orgId}
          orgSlug={orgSlug}
          canManage={can('clinical.protocol.manage')}
        />
      )}
      {activeSection === 'incidents' && (
        <ClinicalIncidentsPanel
          orgId={orgId}
          orgSlug={orgSlug}
          branchId={branchId}
          canManage={can('governance.incident.manage')}
        />
      )}
      {activeSection === 'medical-access' && (
        <MedicalAccessLogsPanel orgId={orgId} branchId={branchId} branches={branches} />
      )}
    </div>
  );
}
