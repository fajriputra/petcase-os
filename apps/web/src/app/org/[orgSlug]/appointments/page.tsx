'use client';

import { useParams } from 'next/navigation';
import { WorkspaceShell } from '@/components/workspace-shell';
import { AppointmentsPageContent } from '@/components/scheduling/appointments-page-content';

export default function AppointmentsPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Janji temu"
      permission="scheduling.appointment.read"
      description="Penjadwalan per cabang dengan perlindungan anti-bentrok slot sumber daya dan check-in antrean."
    >
      {({ org, activeBranchId, can }) => (
        <AppointmentsPageContent
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
          can={can}
        />
      )}
    </WorkspaceShell>
  );
}
