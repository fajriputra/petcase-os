'use client';

import { useParams } from 'next/navigation';
import { LabOrderDetailPageContent } from '@/components/laboratory/lab-order-detail-page-content';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function LabOrderDetailPage() {
  const params = useParams<{ orgSlug: string; orderId: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Detail order laboratorium"
      permission="laboratory.read"
      description="Catat sampel, masukkan parameter hasil pemeriksaan, dan lakukan verifikasi hasil."
    >
      {({ org, activeBranchId, can }) => (
        <LabOrderDetailPageContent
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
          orderId={params.orderId}
          canManage={can('laboratory.manage')}
          canVerify={can('laboratory.verify')}
        />
      )}
    </WorkspaceShell>
  );
}
