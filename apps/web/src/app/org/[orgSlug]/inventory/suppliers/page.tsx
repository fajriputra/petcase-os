'use client';

import { useParams } from 'next/navigation';
import { InventorySectionContent } from '@/components/inventory/inventory-page-content';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function InventorySuppliersPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Pemasok (Supplier)"
      description="Daftar pemasok resmi, kontak, alamat, dan NPWP untuk kebutuhan pengadaan cabang."
      permission={[
        'procurement.supplier.manage',
        'procurement.po.manage',
        'procurement.po.approve',
      ]}
      entitlement="module.procurement"
    >
      {({ org, activeBranchId, can }) => (
        <InventorySectionContent
          section="suppliers"
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
          can={can}
        />
      )}
    </WorkspaceShell>
  );
}
