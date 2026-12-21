'use client';

import { useParams } from 'next/navigation';
import { WorkspaceShell } from '@/components/workspace-shell';
import { BranchesPageContent } from '@/components/settings/branches-page-content';

export default function OrgBranchesSettingsPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Cabang & lokasi"
      permission="org.branch.manage"
      description={(label) =>
        `Kelola cabang fisik, jam operasional 7 hari, kesiapan darurat, dan kuota ${label.toLowerCase()}.`
      }
    >
      {({ org, can }) => (
        <BranchesPageContent
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          canManage={can('org.branch.manage')}
        />
      )}
    </WorkspaceShell>
  );
}
