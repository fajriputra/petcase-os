'use client';

import { useParams } from 'next/navigation';
import { InventorySectionContent } from '@/components/inventory/inventory-page-content';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function InventoryReservationsPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Reservasi Stok"
      description="Pantau dan lepas stok yang ditahan sementara untuk pesanan online, bedah, atau farmasi."
      permission="inventory.stock.read"
      entitlement="module.inventory"
    >
      {({ org, activeBranchId, can }) => (
        <InventorySectionContent
          section="reservations"
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
          can={can}
        />
      )}
    </WorkspaceShell>
  );
}
