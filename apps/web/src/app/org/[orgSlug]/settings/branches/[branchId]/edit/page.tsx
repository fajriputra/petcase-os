'use client';

import { useParams } from 'next/navigation';
import { BranchEditView } from '@/components/branches/branch-edit-view';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function EditBranchPage() {
  const params = useParams<{ orgSlug: string; branchId: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Kelola cabang"
      permission="org.branch.read"
      description="Perbarui profil operasional, jam buka 7 hari, dan QRIS statis cabang."
    >
      {({ org, can }) => (
        <BranchEditView
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={params.branchId}
          canManage={can('org.branch.manage')}
        />
      )}
    </WorkspaceShell>
  );
}
