'use client';

import { useParams } from 'next/navigation';
import { WhatsappChannelCreateForm } from '@/components/integrations/whatsapp-channel-create-form';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function NewWhatsappChannelPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Hubungkan WhatsApp"
      permission="integration.credential.manage"
      description="Tambahkan nomor WhatsApp bisnis untuk mengirim notifikasi otomatis."
    >
      {({ org }) => (
        <WhatsappChannelCreateForm orgId={org.organization_id} orgSlug={params.orgSlug} />
      )}
    </WorkspaceShell>
  );
}
