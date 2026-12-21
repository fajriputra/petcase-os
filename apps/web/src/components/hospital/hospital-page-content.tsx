'use client';

import { EmergencyTriagePanel } from '@/components/hospital/emergency-triage-panel';
import { HOSPITAL_TABS } from '@/components/hospital/hospital.constants';
import { WardBoardPanel } from '@/components/hospital/ward-board-panel';
import { TabAccessDenied } from '@/components/layout/tab-access-denied';
import { TabBar } from '@/components/ui/tab-bar';
import { useAuthorizedTabs } from '@/components/ui/tab-bar.utils';

export function HospitalPageContent({
  orgSlug,
  orgId,
  branchId,
  can,
}: {
  orgSlug: string;
  orgId: string;
  branchId: string | undefined;
  can: (p: string) => boolean;
}) {
  const { visibleTabs, activeTab, setActiveTab } = useAuthorizedTabs(HOSPITAL_TABS, can);

  if (!activeTab) return <TabAccessDenied />;

  return (
    <div className="space-y-6">
      <TabBar tabs={visibleTabs} activeTab={activeTab} onChange={setActiveTab} />
      {activeTab === 'ward-board' && (
        <WardBoardPanel
          orgSlug={orgSlug}
          orgId={orgId}
          branchId={branchId}
          canManageFacility={can('hospital.facility.manage')}
          canManageAdmission={can('hospital.admission.manage')}
        />
      )}
      {activeTab === 'emergency' && (
        <EmergencyTriagePanel
          orgId={orgId}
          orgSlug={orgSlug}
          branchId={branchId}
          canManage={can('hospital.admission.manage')}
        />
      )}
    </div>
  );
}
