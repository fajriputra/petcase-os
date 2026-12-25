'use client';

import { useParams } from 'next/navigation';
import { ProtocolCreateForm } from '@/components/governance/protocol-create-form';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function NewClinicalProtocolPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Tambah protokol & SOP"
      permission="clinical.protocol.manage"
      entitlement="module.clinical"
      description="Buat standar operasional internal untuk tim klinik dan cabang."
    >
      {({ org }) => <ProtocolCreateForm orgId={org.organization_id} orgSlug={params.orgSlug} />}
    </WorkspaceShell>
  );
}
