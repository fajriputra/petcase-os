'use client';

import { CalendarPlus } from 'lucide-react';
import Link from 'next/link';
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <TabBar tabs={visibleTabs} activeTab={activeTab} onChange={setActiveTab} />
        <Link
          href="/me/security#sinkron-kalender"
          className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line-strong bg-white px-3 text-xs font-medium text-ink transition-colors hover:bg-paper-deep"
        >
          <CalendarPlus className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
          <span>Sinkron Kalender</span>
        </Link>
      </div>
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
