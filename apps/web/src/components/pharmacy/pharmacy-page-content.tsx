'use client';

import { TabAccessDenied } from '@/components/layout/tab-access-denied';
import { PharmacyDrugCatalogTab } from '@/components/pharmacy/pharmacy-drug-catalog-tab';
import { PharmacyExpiryControlledPanel } from '@/components/pharmacy/pharmacy-expiry-controlled-panel';
import { PharmacyMarTab } from '@/components/pharmacy/pharmacy-mar-tab';
import { PharmacyPrescriptionsPanel } from '@/components/pharmacy/pharmacy-prescriptions-panel';
import { PHARMACY_TABS } from '@/components/pharmacy/pharmacy.constants';
import { TabBar } from '@/components/ui/tab-bar';
import { useAuthorizedTabs } from '@/components/ui/tab-bar.utils';

export function PharmacyPageContent({
  orgId,
  branchId,
  can,
}: {
  orgId: string;
  branchId: string | undefined;
  can: (p: string) => boolean;
}) {
  const { visibleTabs, activeTab, setActiveTab } = useAuthorizedTabs(PHARMACY_TABS, can);

  if (!activeTab) return <TabAccessDenied />;

  return (
    <div className="space-y-6">
      <div className="print:hidden">
        <TabBar tabs={visibleTabs} activeTab={activeTab} onChange={setActiveTab} />
      </div>

      {activeTab === 'prescriptions' && (
        <PharmacyPrescriptionsPanel
          orgId={orgId}
          branchId={branchId}
          canAuthorize={can('pharmacy.prescription.authorize')}
        />
      )}

      {activeTab === 'mar' && <PharmacyMarTab orgId={orgId} branchId={branchId} />}

      {activeTab === 'drug-catalog' && <PharmacyDrugCatalogTab orgId={orgId} />}

      {activeTab === 'expiry-controlled' && (
        <PharmacyExpiryControlledPanel
          orgId={orgId}
          branchId={branchId}
          canReadControlled={can('pharmacy.controlled.read')}
        />
      )}
    </div>
  );
}
