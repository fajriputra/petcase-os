'use client';

import { useParams } from 'next/navigation';
import { SurgeryDetailWorkspace } from '@/components/surgery/surgery-detail-workspace';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function SurgeryDetailPage() {
  const params = useParams<{ orgSlug: string; surgeryId: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Detail Tindakan Bedah"
      permission="surgery.read"
      description="Daftar periksa pra-operasi, catatan anestesi, laporan bedah, dan pemulihan pasien."
    >
      {({ org, activeBranchId, can }) => (
        <SurgeryDetailWorkspace
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
          surgeryId={params.surgeryId}
          canManage={can('surgery.manage')}
          canOperate={can('surgery.operate')}
          canAnesthesia={can('surgery.anesthesia.record')}
        />
      )}
    </WorkspaceShell>
  );
}
