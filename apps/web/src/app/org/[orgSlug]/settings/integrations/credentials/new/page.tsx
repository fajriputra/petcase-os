'use client';

import { useParams } from 'next/navigation';
import { CredentialCreateForm } from '@/components/integrations/credential-create-form';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function NewIntegrationCredentialPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Tambah kunci integrasi"
      permission="integration.credential.manage"
      description="Simpan kunci akses pembayaran, email, atau layanan pihak ketiga."
    >
      {({ org }) => <CredentialCreateForm orgId={org.organization_id} orgSlug={params.orgSlug} />}
    </WorkspaceShell>
  );
}
