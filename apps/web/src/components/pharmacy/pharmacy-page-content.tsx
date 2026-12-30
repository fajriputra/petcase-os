'use client';

import { TabAccessDenied } from '@/components/layout/tab-access-denied';
import { PharmacyCompoundingPanel } from '@/components/pharmacy/pharmacy-compounding-panel';
import { PharmacyControlledPanel } from '@/components/pharmacy/pharmacy-controlled-panel';
import { PharmacyFefoPanel } from '@/components/pharmacy/pharmacy-fefo-panel';
import { PharmacyFormulasPanel } from '@/components/pharmacy/pharmacy-formulas-panel';
import { PharmacyInteractionsPanel } from '@/components/pharmacy/pharmacy-interactions-panel';
import { PharmacyMarTab } from '@/components/pharmacy/pharmacy-mar-tab';
import { PharmacyPrescriptionsPanel } from '@/components/pharmacy/pharmacy-prescriptions-panel';
import { PharmacyProfilesPanel } from '@/components/pharmacy/pharmacy-profiles-panel';
import { PHARMACY_SECTIONS, PHARMACY_SECTION_MAP } from '@/components/pharmacy/pharmacy.constants';
import type { PharmacySectionId } from '@/components/pharmacy/pharmacy.types';
import { matchesPermissionRule } from '@/components/ui/tab-bar.utils';

export function PharmacySectionContent({
  section,
  orgId,
  orgSlug,
  branchId,
  branchName,
  currentUserName,
  can,
}: {
  section: PharmacySectionId;
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  branchName?: string;
  currentUserName?: string;
  can: (p: string) => boolean;
}) {
  const cfg = PHARMACY_SECTION_MAP[section];
  if (!matchesPermissionRule(cfg.permission, can)) {
    return <TabAccessDenied />;
  }

  switch (section) {
    case 'profiles':
      return <PharmacyProfilesPanel orgId={orgId} />;
    case 'interactions':
      return <PharmacyInteractionsPanel orgId={orgId} />;
    case 'prescriptions':
      return (
        <PharmacyPrescriptionsPanel
          orgId={orgId}
          orgSlug={orgSlug}
          branchId={branchId}
          branchName={branchName}
          currentUserName={currentUserName}
          canCreate={can('pharmacy.prescription.create')}
          canAuthorize={can('pharmacy.prescription.authorize')}
        />
      );
    case 'formulas':
      return (
        <PharmacyFormulasPanel
          orgId={orgId}
          branchId={branchId}
          canManageFormulas={can('pharmacy.catalog.manage')}
        />
      );
    case 'compounding':
      return (
        <PharmacyCompoundingPanel
          orgId={orgId}
          orgSlug={orgSlug}
          branchId={branchId}
          canCreateRecord={can('pharmacy.dispensing.create')}
        />
      );
    case 'mar':
      return <PharmacyMarTab orgId={orgId} orgSlug={orgSlug} branchId={branchId} />;
    case 'fefo':
      return <PharmacyFefoPanel orgId={orgId} orgSlug={orgSlug} branchId={branchId} />;
    case 'controlled':
      return (
        <PharmacyControlledPanel
          orgId={orgId}
          orgSlug={orgSlug}
          branchId={branchId}
          branchName={branchName}
        />
      );
  }
}

export function PharmacyPageContent({
  orgId,
  orgSlug,
  branchId,
  branchName,
  currentUserName,
  can,
}: {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  branchName?: string;
  currentUserName?: string;
  can: (p: string) => boolean;
}) {
  const firstAuthorized = PHARMACY_SECTIONS.find((s) => matchesPermissionRule(s.permission, can));

  if (!firstAuthorized) {
    return <TabAccessDenied />;
  }

  return (
    <PharmacySectionContent
      section={firstAuthorized.id}
      orgId={orgId}
      orgSlug={orgSlug}
      branchId={branchId}
      branchName={branchName}
      currentUserName={currentUserName}
      can={can}
    />
  );
}
