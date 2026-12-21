'use client';

import { useParams } from 'next/navigation';
import { LabOrderCreateForm } from '@/components/laboratory/lab-order-create-form';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function NewLabOrderPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Buat order laboratorium"
      permission="laboratory.manage"
      description="Tambahkan permintaan pemeriksaan laboratorium baru untuk pasien cabang ini."
    >
      {({ org, activeBranchId }) => (
        <LabOrderCreateForm
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
        />
      )}
    </WorkspaceShell>
  );
}
