'use client';

import { WorkspaceShell } from '@/components/workspace-shell';
import { HospitalAdvancedInner } from './hospital-advanced-inner';

export function HospitalAdvancedView({ orgSlug }: { orgSlug: string }) {
  return (
    <WorkspaceShell
      orgSlug={orgSlug}
      title="Klinis Rumah Sakit Lanjutan"
      description="Bank darah veteriner, pemantauan ICU/ventilator, kalibrasi alat medis, radiologi DICOM/PACS, dan ingesti perangkat lab HL7/ASTM."
      permission="hospital.advanced.read"
    >
      {({ org, activeBranchId, can }) => (
        <HospitalAdvancedInner
          orgId={org.organization_id}
          branchId={activeBranchId}
          canManage={can('hospital.advanced.manage')}
        />
      )}
    </WorkspaceShell>
  );
}
