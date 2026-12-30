'use client';

import { TabAccessDenied } from '@/components/layout/tab-access-denied';
import { matchesPermissionRule } from '@/components/ui/tab-bar.utils';
import { ECOMMERCE_SECTION_META, type EcommerceSectionId } from './ecommerce.constants';
import { EcommerceOnlineBookingsTab } from './ecommerce-online-bookings-tab';
import { EcommerceOrdersTab } from './ecommerce-orders-tab';
import { EcommercePromoKitTab } from './ecommerce-promo-kit-tab';
import { EcommerceReviewsTab } from './ecommerce-reviews-tab';
import { EcommerceStoreProfileTab } from './ecommerce-store-profile-tab';

export function EcommercePageContent({
  orgId,
  orgSlug,
  branchId,
  branchCode,
  can,
  section = 'orders',
}: {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  branchCode: string | undefined;
  can: (p: string) => boolean;
  section?: EcommerceSectionId;
}) {
  const meta = ECOMMERCE_SECTION_META[section];
  if (!matchesPermissionRule(meta.permission, can)) {
    return <TabAccessDenied />;
  }

  const canManage = can('ecommerce.manage');

  return (
    <div className="space-y-6">
      {section === 'orders' && (
        <EcommerceOrdersTab orgId={orgId} branchId={branchId} canManage={canManage} />
      )}
      {section === 'bookings' && (
        <EcommerceOnlineBookingsTab orgId={orgId} branchId={branchId} canManage={canManage} />
      )}
      {section === 'reviews' && (
        <EcommerceReviewsTab orgId={orgId} branchId={branchId} canManage={canManage} />
      )}
      {section === 'profile' && (
        <EcommerceStoreProfileTab
          orgId={orgId}
          orgSlug={orgSlug}
          branchId={branchId}
          branchCode={branchCode}
          canManage={canManage}
        />
      )}
      {section === 'promo-kit' && <EcommercePromoKitTab orgId={orgId} branchId={branchId} />}
    </div>
  );
}
