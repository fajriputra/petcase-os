'use client';

import { useParams } from 'next/navigation';
import { PharmacyPageContent } from '@/components/pharmacy/pharmacy-page-content';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function PharmacyPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Farmasi & Racikan"
      description="Kelola profil obat, aturan interaksi, resep & etiket, formula racikan, batch BUD, pemberian obat MAR, antrean FEFO, dan mutasi obat terkontrol."
      entitlement="module.pharmacy"
    >
      {({ org, user, activeBranchId, can }) => {
        const branchName = org.branches.find((b) => b.id === activeBranchId)?.name ?? org.name;
        return (
          <PharmacyPageContent
            orgId={org.organization_id}
            orgSlug={params.orgSlug}
            branchId={activeBranchId}
            branchName={branchName}
            currentUserName={user?.full_name}
            can={can}
          />
        );
      }}
    </WorkspaceShell>
  );
}
