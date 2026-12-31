'use client';

import { useParams } from 'next/navigation';
import { HardwareDevicesView } from '@/components/hardware/hardware-devices-view';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function BranchHardwareDevicesSettingsPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Perangkat & Alat Cabang"
      permission="org.branch.read"
      description="Konfigurasi scanner barcode, printer struk thermal, printer etiket obat, timbangan digital, lab analyzer HL7, dan radiologi DICOM cabang."
    >
      {({ org, activeBranchId, can, hasEntitlement }) => {
        const activeBranch = org.branches.find((b) => b.id === activeBranchId);
        return (
          <HardwareDevicesView
            orgId={org.organization_id}
            branchId={activeBranchId}
            orgName={org.name}
            branchName={activeBranch?.name}
            canManage={can('org.branch.manage')}
            hasClinicalModule={hasEntitlement('module.clinical')}
            hasHospitalModule={hasEntitlement('module.hospital')}
          />
        );
      }}
    </WorkspaceShell>
  );
}
