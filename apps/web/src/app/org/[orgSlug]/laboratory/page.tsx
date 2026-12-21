'use client';

import { useParams } from 'next/navigation';
import { LabOrdersPageContent } from '@/components/laboratory/lab-orders-page-content';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function OrgLaboratoryPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Laboratorium veteriner"
      permission="laboratory.read"
      description="Pencatatan order laboratorium, sampel, parameter hasil klinis, dan verifikasi terkunci."
    >
      {({ org, activeBranchId, can }) => (
        <LabOrdersPageContent
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
          canManage={can('laboratory.manage')}
        />
      )}
    </WorkspaceShell>
  );
}
