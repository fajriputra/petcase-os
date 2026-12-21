'use client';

import { useParams } from 'next/navigation';
import { ProductCreateForm } from '@/components/inventory/product-create-form';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function NewInventoryProductPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Tambah produk"
      permission="inventory.catalog.manage"
      description="Daftarkan produk baru beserta varian awalnya untuk katalog inventaris."
    >
      {({ org }) => <ProductCreateForm orgId={org.organization_id} orgSlug={params.orgSlug} />}
    </WorkspaceShell>
  );
}
