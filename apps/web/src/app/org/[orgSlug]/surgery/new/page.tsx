'use client';

import { useParams } from 'next/navigation';
import { SurgeryCreateForm } from '@/components/surgery/surgery-create-form';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function NewSurgeryPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Jadwalkan pembedahan"
      permission="surgery.manage"
      description="Buat jadwal tindakan bedah baru untuk pasien hewan di cabang aktif."
    >
      {({ org, activeBranchId }) => (
        <SurgeryCreateForm
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
        />
      )}
    </WorkspaceShell>
  );
}
