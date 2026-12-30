'use client';

import { useParams } from 'next/navigation';
import { HospitalPageContent } from '@/components/hospital/hospital-page-content';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function HospitalAdmissionsPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Pasien Rawat Inap"
      description="Pantau pasien rawat inap aktif, kondisi harian, pemantauan tanda vital, dan kepulangan pasien."
      permission={[
        'hospital.admission.read',
        'hospital.admission.manage',
        'hospital.care.record',
      ]}
      entitlement="module.hospital"
    >
      {({ org, activeBranchId, can }) => (
        <HospitalPageContent
          orgSlug={params.orgSlug}
          orgId={org.organization_id}
          branchId={activeBranchId}
          can={can}
          section="admissions"
        />
      )}
    </WorkspaceShell>
  );
}
