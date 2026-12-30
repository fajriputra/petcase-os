'use client';

import { useParams } from 'next/navigation';
import { HospitalPageContent } from '@/components/hospital/hospital-page-content';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function HospitalWardsPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Bangsal & Tempat Tidur"
      description="Kelola daftar bangsal, ruang perawatan, dan ketersediaan tempat tidur rawat inap cabang."
      permission={['hospital.admission.read', 'hospital.facility.manage']}
      entitlement="module.hospital"
    >
      {({ org, activeBranchId, can }) => (
        <HospitalPageContent
          orgSlug={params.orgSlug}
          orgId={org.organization_id}
          branchId={activeBranchId}
          can={can}
          section="wards"
        />
      )}
    </WorkspaceShell>
  );
}
