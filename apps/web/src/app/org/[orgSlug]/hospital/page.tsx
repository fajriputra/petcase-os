'use client';

import { useParams } from 'next/navigation';
import { WorkspaceShell } from '@/components/workspace-shell';
import { HospitalPageContent } from '@/components/hospital/hospital-page-content';

export default function HospitalPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Rawat Inap & IGD"
      description="Pantau papan bangsal, penempatan tempat tidur, pemantauan pasien, serta triase gawat darurat."
    >
      {({ org, activeBranchId, can }) => (
        <HospitalPageContent
          orgSlug={params.orgSlug}
          orgId={org.organization_id}
          branchId={activeBranchId}
          can={can}
        />
      )}
    </WorkspaceShell>
  );
}
