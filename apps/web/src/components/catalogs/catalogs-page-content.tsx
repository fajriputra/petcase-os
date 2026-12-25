'use client';

import { CATALOG_TABS } from '@/components/catalogs/catalogs.constants';
import { ClinicalCatalogTab } from '@/components/catalogs/clinical-catalog-tab';
import { InventoryCatalogTab } from '@/components/catalogs/inventory-catalog-tab';
import { ResourcesCatalogTab } from '@/components/catalogs/resources-catalog-tab';
import { ServicesCatalogTab } from '@/components/catalogs/services-catalog-tab';
import { SpeciesReferenceTab } from '@/components/catalogs/species-reference-tab';
import { TaxRatesCatalogTab } from '@/components/catalogs/tax-rates-catalog-tab';
import { TabAccessDenied } from '@/components/layout/tab-access-denied';
import { TabBar } from '@/components/ui/tab-bar';
import { useAuthorizedTabs } from '@/components/ui/tab-bar.utils';

export function CatalogsPageContent({
  orgId,
  orgSlug,
  branchId,
  can,
  hasEntitlement,
}: {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  can: (permission: string) => boolean;
  hasEntitlement?: (featureCode: string | undefined) => boolean;
}) {
  const { visibleTabs, activeTab, setActiveTab } = useAuthorizedTabs(
    CATALOG_TABS,
    can,
    hasEntitlement,
  );

  if (!activeTab) return <TabAccessDenied />;

  return (
    <div className="space-y-6">
      <TabBar tabs={visibleTabs} activeTab={activeTab} onChange={setActiveTab} />

      {activeTab === 'services' && (
        <ServicesCatalogTab
          orgId={orgId}
          orgSlug={orgSlug}
          canManage={can('scheduling.catalog.manage')}
        />
      )}
      {activeTab === 'inventory' && (
        <InventoryCatalogTab
          orgId={orgId}
          orgSlug={orgSlug}
          canManage={can('inventory.catalog.manage')}
        />
      )}
      {activeTab === 'tax-rates' && (
        <TaxRatesCatalogTab orgId={orgId} orgSlug={orgSlug} canManage={can('finance.tax.manage')} />
      )}
      {activeTab === 'resources' && (
        <ResourcesCatalogTab
          orgId={orgId}
          orgSlug={orgSlug}
          branchId={branchId}
          canManage={can('scheduling.resource.manage')}
        />
      )}
      {activeTab === 'clinical' && (
        <ClinicalCatalogTab
          orgId={orgId}
          orgSlug={orgSlug}
          canManage={can('clinical.catalog.manage')}
        />
      )}
      {activeTab === 'species' && <SpeciesReferenceTab orgId={orgId} />}
    </div>
  );
}
