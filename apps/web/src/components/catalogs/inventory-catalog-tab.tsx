'use client';

import { CategoriesCatalogTab } from './categories-catalog-tab';

interface InventoryCatalogTabProps {
  orgId: string;
  orgSlug: string;
  canManage: boolean;
}

/** Legacy wrapper — rute terpisah kini menggunakan CategoriesCatalogTab & UnitsCatalogTab. */
export function InventoryCatalogTab({ orgId, orgSlug, canManage }: InventoryCatalogTabProps) {
  return <CategoriesCatalogTab orgId={orgId} orgSlug={orgSlug} canManage={canManage} />;
}
