'use client';

import { DiagnosesCatalogTab } from './diagnoses-catalog-tab';

interface ClinicalCatalogTabProps {
  orgId: string;
  orgSlug: string;
  canManage: boolean;
}

/** Legacy wrapper — rute terpisah kini menggunakan DiagnosesCatalogTab & ProceduresCatalogTab. */
export function ClinicalCatalogTab({ orgId, orgSlug, canManage }: ClinicalCatalogTabProps) {
  return <DiagnosesCatalogTab orgId={orgId} orgSlug={orgSlug} canManage={canManage} />;
}
