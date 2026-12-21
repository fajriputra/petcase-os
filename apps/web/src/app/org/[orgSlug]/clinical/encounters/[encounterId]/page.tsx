'use client';

import { useParams } from 'next/navigation';
import { WorkspaceShell } from '@/components/workspace-shell';
import { EncounterDetailPageContent } from '@/components/clinical/encounter-detail-page-content';

export default function EncounterDetailPage() {
  const params = useParams<{ orgSlug: string; encounterId: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Lembar rekam medis (SOAP)"
      permission="clinical.encounter.read"
      description="Detail kunjungan klinis, tanda vital, diagnosis, finalisasi atestasi, dan amandemen."
    >
      {({ org, activeBranchId, can }) => (
        <EncounterDetailPageContent
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
          encounterId={params.encounterId}
          can={can}
        />
      )}
    </WorkspaceShell>
  );
}
