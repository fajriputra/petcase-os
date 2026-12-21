'use client';

import { WorkspaceShell } from '@/components/workspace-shell';
import { OrgOverviewInner } from './org-overview-inner';

export function OrgOverviewView({ orgSlug }: { orgSlug: string }) {
  return (
    <WorkspaceShell
      orgSlug={orgSlug}
      title="Ringkasan Multi-Cabang"
      description="Pantau utilisasi paket, performa seluruh cabang, dan peringatan operasional dalam satu layar."
      permission="org.settings.read"
    >
      {({ org }) => <OrgOverviewInner orgId={org.organization_id} orgSlug={orgSlug} />}
    </WorkspaceShell>
  );
}
