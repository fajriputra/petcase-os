'use client';

import { useParams } from 'next/navigation';
import { BranchCreateForm } from '@/components/branches/branch-create-form';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function NewBranchPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Tambah cabang"
      permission="org.branch.manage"
      description="Tambahkan cabang fisik baru beserta jadwal operasional standarnya."
    >
      {({ org }) => <BranchCreateForm orgId={org.organization_id} orgSlug={params.orgSlug} />}
    </WorkspaceShell>
  );
}
