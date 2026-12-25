'use client';

import { useParams } from 'next/navigation';
import { WorkspaceShell } from '@/components/workspace-shell';
import { InventoryPageContent } from '@/components/inventory/inventory-page-content';

export default function InventoryPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Inventaris & pengadaan"
      description="Pantau mutasi stok, opname berkala, transfer antar-gudang, dan pengadaan pemasok."
    >
      {({ org, activeBranchId, can, hasEntitlement }) => (
        <InventoryPageContent
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
          can={can}
          hasEntitlement={hasEntitlement}
        />
      )}
    </WorkspaceShell>
  );
}
