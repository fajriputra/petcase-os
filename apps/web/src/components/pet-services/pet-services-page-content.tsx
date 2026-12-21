'use client';

import { TabAccessDenied } from '@/components/layout/tab-access-denied';
import { BoardingPanel } from '@/components/pet-services/boarding-panel';
import { GroomingBoardPanel } from '@/components/pet-services/grooming-board-panel';
import { PET_SERVICES_TABS } from '@/components/pet-services/pet-services.constants';
import { TabBar } from '@/components/ui/tab-bar';
import { useAuthorizedTabs } from '@/components/ui/tab-bar.utils';

export function PetServicesPageContent({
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
    PET_SERVICES_TABS,
    can,
    hasEntitlement,
  );

  if (!activeTab) return <TabAccessDenied />;

  return (
    <div className="space-y-6">
      <TabBar tabs={visibleTabs} activeTab={activeTab} onChange={setActiveTab} />
      {activeTab === 'grooming' && (
        <GroomingBoardPanel
          orgId={orgId}
          orgSlug={orgSlug}
          branchId={branchId}
          canManage={can('grooming.manage')}
        />
      )}
      {activeTab === 'boarding' && (
        <BoardingPanel
          orgId={orgId}
          orgSlug={orgSlug}
          branchId={branchId}
          canManage={can('boarding.manage')}
        />
      )}
    </div>
  );
}
