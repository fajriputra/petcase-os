'use client';

import { useParams } from 'next/navigation';
import { AdmissionDetailPanel } from '@/components/hospital/admission-detail-panel';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function AdmissionDetailPage() {
  const params = useParams<{ orgSlug: string; admissionId: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Detail Rawat Inap"
      permission="hospital.admission.read"
      description="Catatan monitoring tanda vital, riwayat penempatan bed, dan penyelesaian rawat inap."
    >
      {({ org, activeBranchId, can }) => (
        <AdmissionDetailPanel
          orgId={org.organization_id}
          branchId={activeBranchId}
          admissionId={params.admissionId}
          canRecordCare={can('hospital.care.record')}
          canManageAdmission={can('hospital.admission.manage')}
        />
      )}
    </WorkspaceShell>
  );
}
