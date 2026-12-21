'use client';

import { useParams } from 'next/navigation';
import { AppointmentCreateForm } from '@/components/scheduling/appointment-create-form';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function NewAppointmentPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Buat janji temu"
      permission="scheduling.appointment.manage"
      description="Jadwalkan kunjungan pasien pada dokter, ruang periksa, atau stasiun grooming cabang aktif."
    >
      {({ org, activeBranchId }) => (
        <AppointmentCreateForm
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
        />
      )}
    </WorkspaceShell>
  );
}
