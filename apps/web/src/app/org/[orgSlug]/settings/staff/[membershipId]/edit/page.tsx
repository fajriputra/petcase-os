'use client';

import { useParams } from 'next/navigation';
import { StaffAccessEditView } from '@/components/settings/staff-access-edit-view';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function EditStaffAccessPage() {
  const params = useParams<{ orgSlug: string; membershipId: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Atur akses staf"
      permission="org.membership.manage"
      description="Kelola cakupan cabang dan penugasan peran untuk anggota staf."
    >
      {({ org }) => (
        <StaffAccessEditView
          org={org}
          orgSlug={params.orgSlug}
          membershipId={params.membershipId}
        />
      )}
    </WorkspaceShell>
  );
}
