'use client';

import { ApprovalsPanel } from '@/components/governance/approvals-panel';
import { ClinicalIncidentsPanel } from '@/components/governance/clinical-incidents-panel';
import { ClinicalProtocolsPanel } from '@/components/governance/clinical-protocols-panel';
import { GOVERNANCE_TABS } from '@/components/governance/governance.constants';
import { MedicalAccessLogsPanel } from '@/components/governance/medical-access-logs-panel';
import { TabAccessDenied } from '@/components/layout/tab-access-denied';
import { TabBar } from '@/components/ui/tab-bar';
import { useAuthorizedTabs } from '@/components/ui/tab-bar.utils';

export function GovernancePageContent({
  orgId,
  orgSlug,
  branchId,
  can,
  hasEntitlement,
}: {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  can: (p: string) => boolean;
  hasEntitlement?: (featureCode: string | undefined) => boolean;
}) {
  const { visibleTabs, activeTab, setActiveTab } = useAuthorizedTabs(
    GOVERNANCE_TABS,
    can,
    hasEntitlement,
  );

  if (!activeTab) return <TabAccessDenied />;

  return (
    <div className="space-y-6">
      <TabBar tabs={visibleTabs} activeTab={activeTab} onChange={setActiveTab} />
      {activeTab === 'approvals' && (
        <ApprovalsPanel orgId={orgId} canAct={can('governance.approval.act')} />
      )}
      {activeTab === 'protocols' && (
        <ClinicalProtocolsPanel
          orgId={orgId}
          orgSlug={orgSlug}
          canManage={can('clinical.protocol.manage')}
        />
      )}
      {activeTab === 'incidents' && (
        <ClinicalIncidentsPanel
          orgId={orgId}
          orgSlug={orgSlug}
          branchId={branchId}
          canManage={can('governance.incident.manage')}
        />
      )}
      {activeTab === 'medical-access' && <MedicalAccessLogsPanel orgId={orgId} />}
    </div>
  );
}
