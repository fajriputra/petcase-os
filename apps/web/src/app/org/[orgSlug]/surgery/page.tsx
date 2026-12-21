'use client';

import { useParams } from 'next/navigation';
import { SurgeryListPanel } from '@/components/surgery/surgery-list-panel';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function SurgeryPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Pembedahan & Anestesi"
      permission="surgery.read"
      description="Kelola jadwal operasi, persiapan pra-tindakan, pemantauan anestesi, dan catatan pemulihan."
    >
      {({ org, activeBranchId, can }) => (
        <SurgeryListPanel
          orgSlug={params.orgSlug}
          orgId={org.organization_id}
          branchId={activeBranchId}
          canManage={can('surgery.manage')}
        />
      )}
    </WorkspaceShell>
  );
}
