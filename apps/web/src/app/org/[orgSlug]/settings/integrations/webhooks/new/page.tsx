'use client';

import { useParams } from 'next/navigation';
import { WebhookEndpointCreateForm } from '@/components/integrations/webhook-endpoint-create-form';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function NewWebhookEndpointPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Tambah tujuan notifikasi"
      permission="integration.webhook.manage"
      entitlement="module.webhooks"
      description="Daftarkan alamat sistem eksternal untuk menerima pembaruan status otomatis."
    >
      {({ org }) => (
        <WebhookEndpointCreateForm orgId={org.organization_id} orgSlug={params.orgSlug} />
      )}
    </WorkspaceShell>
  );
}
