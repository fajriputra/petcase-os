'use client';

import { useParams } from 'next/navigation';
import { WorkspaceShell } from '@/components/workspace-shell';
import { CustomersPageContent } from '@/components/customers/customers-page-content';

export default function CustomersPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Pelanggan"
      permission="customer.read"
      description={(label) =>
        `Basis data pemilik hewan lintas cabang untuk ${label.toLowerCase()}, dilengkapi kontrol privasi data.`
      }
    >
      {({ org, can }) => (
        <CustomersPageContent orgId={org.organization_id} orgSlug={params.orgSlug} can={can} />
      )}
    </WorkspaceShell>
  );
}
