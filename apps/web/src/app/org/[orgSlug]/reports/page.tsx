'use client';

import { useParams } from 'next/navigation';
import { ReportsPageContent } from '@/components/reports/reports-page-content';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function OrgReportsPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Ringkasan BI & Ekspor"
      permission="reports.read"
      description="Analitik performa lintas cabang, ringkasan pendapatan, dan ekspor berkas Excel/CSV."
    >
      {({ org, can }) => (
        <ReportsPageContent
          orgId={org.organization_id}
          orgSlug={org.slug}
          branches={org.branches}
          canExport={can('reports.export')}
          currencyCode={org.currency_code}
          section="overview"
        />
      )}
    </WorkspaceShell>
  );
}
