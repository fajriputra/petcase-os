'use client';

import { useParams } from 'next/navigation';
import { CustomerForm } from '@/components/customers/customer-form';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function NewCustomerPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Tambah pelanggan"
      permission="customer.manage"
      description="Daftarkan pemilik hewan baru untuk seluruh cabang."
    >
      {({ org }) => <CustomerForm orgId={org.organization_id} orgSlug={params.orgSlug} />}
    </WorkspaceShell>
  );
}
