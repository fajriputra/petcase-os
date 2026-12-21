'use client';

import { useParams } from 'next/navigation';
import { EcommercePageContent } from '@/components/ecommerce/ecommerce-page-content';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function OrgEcommercePage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Toko online & booking publik"
      description="Kelola profil direktori lokasi, pesanan toko online dengan kurir, booking online 24/7, serta ulasan pelanggan."
    >
      {({ org, activeBranchId, activeBranchCode, can }) => (
        <EcommercePageContent
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
          branchCode={activeBranchCode}
          can={can}
        />
      )}
    </WorkspaceShell>
  );
}
