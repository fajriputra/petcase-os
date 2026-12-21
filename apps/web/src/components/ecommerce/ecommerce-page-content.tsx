'use client';

import { TabAccessDenied } from '@/components/layout/tab-access-denied';
import { TabBar } from '@/components/ui/tab-bar';
import { useAuthorizedTabs } from '@/components/ui/tab-bar.utils';
import { ECOMMERCE_WORKSPACE_TABS } from './ecommerce.constants';
import { EcommerceOnlineBookingsTab } from './ecommerce-online-bookings-tab';
import { EcommerceOrdersTab } from './ecommerce-orders-tab';
import { EcommerceReviewsTab } from './ecommerce-reviews-tab';
import { EcommerceStoreProfileTab } from './ecommerce-store-profile-tab';

export function EcommercePageContent({
  orgId,
  orgSlug,
  branchId,
  branchCode,
  can,
}: {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  branchCode: string | undefined;
  can: (p: string) => boolean;
}) {
  const { visibleTabs, activeTab, setActiveTab } = useAuthorizedTabs(ECOMMERCE_WORKSPACE_TABS, can);
  const canManage = can('ecommerce.manage');

  if (!activeTab) return <TabAccessDenied />;

  return (
    <div className="space-y-6">
      <TabBar tabs={visibleTabs} activeTab={activeTab} onChange={setActiveTab} />
      {activeTab === 'orders' && (
        <EcommerceOrdersTab orgId={orgId} branchId={branchId} canManage={canManage} />
      )}
      {activeTab === 'bookings' && (
        <EcommerceOnlineBookingsTab orgId={orgId} branchId={branchId} canManage={canManage} />
      )}
      {activeTab === 'reviews' && (
        <EcommerceReviewsTab orgId={orgId} branchId={branchId} canManage={canManage} />
      )}
      {activeTab === 'profile' && (
        <EcommerceStoreProfileTab
          orgId={orgId}
          orgSlug={orgSlug}
          branchId={branchId}
          branchCode={branchCode}
          canManage={canManage}
        />
      )}
    </div>
  );
}
