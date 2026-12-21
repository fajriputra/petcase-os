'use client';

import { useParams } from 'next/navigation';
import { WorkspaceShell } from '@/components/workspace-shell';
import { PharmacyCompoundingPanel } from '@/components/pharmacy/pharmacy-compounding-panel';
import { PharmacyPageContent } from '@/components/pharmacy/pharmacy-page-content';

export default function PharmacyPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Farmasi & obat"
      description="Kelola resep obat, penyiapan prioritas kedaluwarsa, pantauan stok, dan catatan obat terkontrol."
    >
      {({ org, activeBranchId, can }) => (
        <div className="space-y-6">
          <PharmacyPageContent orgId={org.organization_id} branchId={activeBranchId} can={can} />
          {can('pharmacy.prescription.read') && (
            <PharmacyCompoundingPanel
              orgId={org.organization_id}
              branchId={activeBranchId}
              canManage={can('pharmacy.dispensing.create')}
            />
          )}
        </div>
      )}
    </WorkspaceShell>
  );
}
