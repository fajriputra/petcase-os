'use client';

import { useParams } from 'next/navigation';
import { HospitalPageContent } from '@/components/hospital/hospital-page-content';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function HospitalEmergencyPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Gawat Darurat (IGD)"
      description="Kelola antrean triase gawat darurat hewan berdasarkan tingkat kegawatan dan stabilisasi."
      permission={['hospital.admission.read', 'hospital.admission.manage', 'hospital.care.record']}
      entitlement="module.hospital"
    >
      {({ org, activeBranchId, can }) => (
        <HospitalPageContent
          orgSlug={params.orgSlug}
          orgId={org.organization_id}
          branchId={activeBranchId}
          can={can}
          section="emergency"
        />
      )}
    </WorkspaceShell>
  );
}
