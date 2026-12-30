'use client';

import { CATALOG_TABS } from '@/components/catalogs/catalogs.constants';
import type { CatalogTabId } from '@/components/catalogs/catalogs.types';
import { CategoriesCatalogTab } from '@/components/catalogs/categories-catalog-tab';
import { DiagnosesCatalogTab } from '@/components/catalogs/diagnoses-catalog-tab';
import { ProceduresCatalogTab } from '@/components/catalogs/procedures-catalog-tab';
import { ResourcesCatalogTab } from '@/components/catalogs/resources-catalog-tab';
import { ServicesCatalogTab } from '@/components/catalogs/services-catalog-tab';
import { SpeciesReferenceTab } from '@/components/catalogs/species-reference-tab';
import { TaxRatesCatalogTab } from '@/components/catalogs/tax-rates-catalog-tab';
import { UnitsCatalogTab } from '@/components/catalogs/units-catalog-tab';
import { TabAccessDenied } from '@/components/layout/tab-access-denied';
import { filterAuthorizedTabs } from '@/components/ui/tab-bar.utils';

function normalizeCatalogSection(section?: CatalogTabId): CatalogTabId | undefined {
  if (section === 'inventory') return 'categories';
  if (section === 'clinical') return 'diagnoses';
  return section;
}

export function CatalogsPageContent({
  orgId,
  orgSlug,
  branchId,
  currencyCode = 'IDR',
  can,
  hasEntitlement,
  section,
}: {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  currencyCode?: string;
  can: (permission: string) => boolean;
  hasEntitlement?: (featureCode: string | undefined) => boolean;
  section?: CatalogTabId;
}) {
  const normalizedSection = normalizeCatalogSection(section);
  const authorizedTabs = filterAuthorizedTabs(CATALOG_TABS, can, hasEntitlement);
  const activeSection = normalizedSection
    ? authorizedTabs.some((t) => t.id === normalizedSection)
      ? normalizedSection
      : null
    : (authorizedTabs[0]?.id ?? null);

  if (!activeSection) return <TabAccessDenied />;

  return (
    <div className="space-y-6">
      {activeSection === 'services' && (
        <ServicesCatalogTab
          orgId={orgId}
          orgSlug={orgSlug}
          currencyCode={currencyCode}
          canManage={can('scheduling.catalog.manage')}
        />
      )}
      {activeSection === 'categories' && (
        <CategoriesCatalogTab
          orgId={orgId}
          orgSlug={orgSlug}
          canManage={can('inventory.catalog.manage')}
        />
      )}
      {activeSection === 'units' && (
        <UnitsCatalogTab
          orgId={orgId}
          orgSlug={orgSlug}
          canManage={can('inventory.catalog.manage')}
        />
      )}
      {activeSection === 'tax-rates' && (
        <TaxRatesCatalogTab orgId={orgId} orgSlug={orgSlug} canManage={can('finance.tax.manage')} />
      )}
      {activeSection === 'resources' && (
        <ResourcesCatalogTab
          orgId={orgId}
          orgSlug={orgSlug}
          branchId={branchId}
          canManage={can('scheduling.resource.manage')}
        />
      )}
      {activeSection === 'diagnoses' && (
        <DiagnosesCatalogTab
          orgId={orgId}
          orgSlug={orgSlug}
          canManage={can('clinical.catalog.manage')}
        />
      )}
      {activeSection === 'procedures' && (
        <ProceduresCatalogTab
          orgId={orgId}
          orgSlug={orgSlug}
          currencyCode={currencyCode}
          canManage={can('clinical.catalog.manage')}
        />
      )}
      {activeSection === 'species' && <SpeciesReferenceTab orgId={orgId} />}
    </div>
  );
}
