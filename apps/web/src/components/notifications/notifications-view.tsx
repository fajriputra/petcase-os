'use client';

import { useQueryClient } from '@tanstack/react-query';
import { WorkspaceShell } from '@/components/workspace-shell';
import { NotificationsInner } from './notifications-inner';

export function NotificationsView({ orgSlug }: { orgSlug: string }) {
  const qc = useQueryClient();

  return (
    <WorkspaceShell
      orgSlug={orgSlug}
      title="Pusat Notifikasi"
      description="Pantau pemberitahuan operasional cabang dan atur preferensi kanal notifikasi Anda."
      permission="notifications.read"
    >
      {({ org, activeBranchId, can }) => (
        <NotificationsInner
          orgId={org.organization_id}
          branchId={activeBranchId}
          canSendTest={can('org.branch.manage')}
          onRefresh={() => {
            void qc.invalidateQueries({ queryKey: ['notifications', org.organization_id] });
          }}
        />
      )}
    </WorkspaceShell>
  );
}
