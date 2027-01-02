'use client';

import { useParams } from 'next/navigation';
import { WorkspaceShell } from '@/components/workspace-shell';
import { QueuesPageContent } from '@/components/scheduling/queues-page-content';

export default function QueuesPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      wide
      orgSlug={params.orgSlug}
      title="Antrean cabang"
      permission="scheduling.appointment.read"
      description="Papan antrean harian untuk pasien walk-in maupun hasil check-in janji temu."
    >
      {({ org, activeBranchId, activeBranchCode, can }) => (
        <QueuesPageContent
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
          branchCode={activeBranchCode}
          timeZone={org.timezone}
          can={can}
        />
      )}
    </WorkspaceShell>
  );
}
