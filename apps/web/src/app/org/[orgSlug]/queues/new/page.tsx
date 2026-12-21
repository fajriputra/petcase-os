'use client';

import { useParams } from 'next/navigation';
import { QueueTicketCreateForm } from '@/components/scheduling/queue-ticket-create-form';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function NewQueueTicketPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Tiket antrean baru"
      permission="scheduling.appointment.manage"
      description="Terbitkan nomor antrean baru untuk pasien walk-in pada cabang aktif."
    >
      {({ org, activeBranchId }) => (
        <QueueTicketCreateForm
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
        />
      )}
    </WorkspaceShell>
  );
}
