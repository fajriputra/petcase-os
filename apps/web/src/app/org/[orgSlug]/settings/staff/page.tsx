'use client';

import { useParams } from 'next/navigation';
import { WorkspaceShell } from '@/components/workspace-shell';
import { StaffPageContent } from '@/components/settings/staff-page-content';

export default function OrgStaffSettingsPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Staf & keanggotaan"
      permission="org.membership.read"
      description={(label) =>
        `Kelola staf aktif, cakupan cabang, peran per cabang, dan akses pada ${label.toLowerCase()}.`
      }
    >
      {({ org, can }) => (
        <StaffPageContent
          org={org}
          orgSlug={params.orgSlug}
          canManage={can('org.membership.manage')}
        />
      )}
    </WorkspaceShell>
  );
}
