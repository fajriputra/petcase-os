'use client';

import { useParams } from 'next/navigation';
import { SubscriptionPageContent } from '@/components/settings/subscription-page-content';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function OrgSubscriptionSettingsPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Langganan & modul"
      permission="org.billing.read"
      description={(label) =>
        `Pantau pemakaian kuota, aktifkan modul bisnis, dan kelola paket ${label.toLowerCase()}.`
      }
    >
      {({ org, user, can }) => (
        <SubscriptionPageContent
          orgId={org.organization_id}
          user={user}
          canManage={can('org.billing.manage')}
        />
      )}
    </WorkspaceShell>
  );
}
