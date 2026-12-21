'use client';

import { useParams } from 'next/navigation';
import { WorkspaceShell } from '@/components/workspace-shell';
import { AuditLogsPageContent } from '@/components/settings/audit-logs-page-content';

export default function OrgAuditLogsPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Log audit"
      permission="governance.audit.read"
      description={(label) =>
        `Catatan kronologis perubahan izin, cabang, langganan, dan percobaan akses ditolak pada ${label.toLowerCase()}.`
      }
    >
      {({ org }) => <AuditLogsPageContent orgId={org.organization_id} timezone={org.timezone} />}
    </WorkspaceShell>
  );
}
