'use client';

import { useParams } from 'next/navigation';
import { WorkspaceShell } from '@/components/workspace-shell';
import { EncountersPageContent } from '@/components/clinical/encounters-page-content';

export default function ClinicalEncountersPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Kunjungan klinis"
      permission="clinical.encounter.read"
      description="Rekam medis pemeriksaan hewan dengan penguncian catatan final, lampiran aman, dan riwayat amandemen."
    >
      {({ org, activeBranchId, can }) => (
        <EncountersPageContent
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
          can={can}
        />
      )}
    </WorkspaceShell>
  );
}
