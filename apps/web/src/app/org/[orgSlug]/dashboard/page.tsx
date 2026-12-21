'use client';

import { useParams } from 'next/navigation';
import { WorkspaceShell } from '@/components/workspace-shell';
import { DashboardPageContent } from '@/components/dashboard/dashboard-page-content';

export default function OrgDashboardPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Dashboard"
      description={(label) =>
        `Ringkasan cabang, kuota, modul aktif, dan aktivitas audit ${label.toLowerCase()}.`
      }
    >
      {({ org, user, activeBranchCode, can }) => (
        <DashboardPageContent org={org} user={user} activeBranchCode={activeBranchCode} can={can} />
      )}
    </WorkspaceShell>
  );
}
