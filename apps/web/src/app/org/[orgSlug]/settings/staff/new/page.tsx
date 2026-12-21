'use client';

import { useParams } from 'next/navigation';
import { StaffInviteForm } from '@/components/settings/staff-invite-form';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function NewStaffPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Undang staf"
      permission="org.membership.manage"
      description="Tambahkan anggota tim baru dan atur cakupan cabang awalnya."
    >
      {({ org, user }) => <StaffInviteForm org={org} orgSlug={params.orgSlug} user={user} />}
    </WorkspaceShell>
  );
}
