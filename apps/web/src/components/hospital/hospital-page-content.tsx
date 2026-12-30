'use client';

import { AdmissionsPanel } from '@/components/hospital/admissions-panel';
import { EmergencyTriagePanel } from '@/components/hospital/emergency-triage-panel';
import { WardBoardPanel } from '@/components/hospital/ward-board-panel';
import { TabAccessDenied } from '@/components/layout/tab-access-denied';
import { matchesPermissionRule } from '@/components/ui/tab-bar.utils';

export type HospitalSectionId = 'wards' | 'admissions' | 'emergency';

const WARDS_PERMS = ['hospital.admission.read', 'hospital.facility.manage'] as const;

const ADMISSIONS_PERMS = [
  'hospital.admission.read',
  'hospital.admission.manage',
  'hospital.care.record',
] as const;

const EMERGENCY_PERMS = [
  'hospital.admission.read',
  'hospital.admission.manage',
  'hospital.care.record',
] as const;

export function HospitalPageContent({
  orgSlug,
  orgId,
  branchId,
  can,
  section,
}: {
  orgSlug: string;
  orgId: string;
  branchId: string | undefined;
  can: (p: string) => boolean;
  section?: HospitalSectionId;
}) {
  const canWards = matchesPermissionRule(WARDS_PERMS, can);
  const canAdmissions = matchesPermissionRule(ADMISSIONS_PERMS, can);
  const canEmergency = matchesPermissionRule(EMERGENCY_PERMS, can);

  const activeSection: HospitalSectionId | null = section
    ? section === 'wards'
      ? canWards
        ? 'wards'
        : null
      : section === 'admissions'
        ? canAdmissions
          ? 'admissions'
          : null
        : canEmergency
          ? 'emergency'
          : null
    : canAdmissions
      ? 'admissions'
      : canWards
        ? 'wards'
        : canEmergency
          ? 'emergency'
          : null;

  if (!activeSection) return <TabAccessDenied />;

  return (
    <div className="space-y-6">
      {activeSection === 'wards' && (
        <WardBoardPanel
          orgSlug={orgSlug}
          orgId={orgId}
          branchId={branchId}
          canManageFacility={can('hospital.facility.manage')}
        />
      )}
      {activeSection === 'admissions' && (
        <AdmissionsPanel
          orgSlug={orgSlug}
          orgId={orgId}
          branchId={branchId}
          canManageAdmission={can('hospital.admission.manage')}
          canIssueInvoice={can('finance.invoice.manage')}
          canRecordPayment={can('finance.payment.record')}
          canReadInvoice={can('finance.invoice.read')}
        />
      )}
      {activeSection === 'emergency' && (
        <EmergencyTriagePanel
          orgId={orgId}
          orgSlug={orgSlug}
          branchId={branchId}
          canManage={can('hospital.admission.manage')}
          canIssueInvoice={can('finance.invoice.manage')}
          canRecordPayment={can('finance.payment.record')}
          canReadInvoice={can('finance.invoice.read')}
        />
      )}
    </div>
  );
}
