'use client';

import { useParams } from 'next/navigation';
import { PetCreateForm } from '@/components/patients/pet-create-form';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function NewPatientPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Daftarkan pasien hewan"
      permission="patient.manage"
      description="Tambahkan profil pasien hewan baru untuk seluruh cabang."
    >
      {({ org }) => <PetCreateForm orgId={org.organization_id} orgSlug={params.orgSlug} />}
    </WorkspaceShell>
  );
}
