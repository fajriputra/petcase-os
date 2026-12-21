'use client';

import { useParams } from 'next/navigation';
import { WorkspaceShell } from '@/components/workspace-shell';
import { Pet360PageContent } from '@/components/patients/pet360-page-content';

export default function PetDetailPage() {
  const params = useParams<{ orgSlug: string; petId: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Pasien 360"
      permission="patient.read"
      description="Ringkasan kontinuitas identitas, alergi, kondisi medis, berat badan, kepemilikan, dan linimasa."
    >
      {({ org, activeBranchId, can }) => (
        <Pet360PageContent
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
          petId={params.petId}
          can={can}
        />
      )}
    </WorkspaceShell>
  );
}
