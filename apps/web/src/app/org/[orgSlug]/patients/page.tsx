'use client';

import { useParams } from 'next/navigation';
import { WorkspaceShell } from '@/components/workspace-shell';
import { PatientsPageContent } from '@/components/patients/patients-page-content';

export default function PatientsPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Pasien hewan"
      permission="patient.read"
      description="Daftar pasien hewan lintas cabang dengan indikator alergi aktif dan berat terakhir."
    >
      {({ org, can }) => (
        <PatientsPageContent orgId={org.organization_id} orgSlug={params.orgSlug} can={can} />
      )}
    </WorkspaceShell>
  );
}
