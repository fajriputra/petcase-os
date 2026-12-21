'use client';

import { useParams } from 'next/navigation';
import { IncidentCreateForm } from '@/components/governance/incident-create-form';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function NewClinicalIncidentPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Laporkan insiden"
      permission="governance.incident.manage"
      description="Catat kejadian operasional atau klinis untuk ditindaklanjuti pada cabang aktif."
    >
      {({ org, activeBranchId }) => (
        <IncidentCreateForm
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
        />
      )}
    </WorkspaceShell>
  );
}
