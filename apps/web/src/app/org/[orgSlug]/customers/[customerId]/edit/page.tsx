'use client';

import { useParams } from 'next/navigation';
import { WorkspaceShell } from '@/components/workspace-shell';
import { EditCustomerPageContent } from '@/components/customers/edit-customer-page-content';

export default function EditCustomerPage() {
  const params = useParams<{ orgSlug: string; customerId: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Ubah pelanggan"
      permission="customer.manage"
      description="Perbarui informasi kontak dan alamat pemilik hewan."
    >
      {({ org }) => (
        <EditCustomerPageContent
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          customerId={params.customerId}
        />
      )}
    </WorkspaceShell>
  );
}
