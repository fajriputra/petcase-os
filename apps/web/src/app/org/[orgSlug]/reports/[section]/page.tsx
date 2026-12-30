'use client';

import { notFound, useParams } from 'next/navigation';
import {
  REPORTS_SECTION_META,
  type ReportsSectionId,
} from '@/components/reports/reports.constants';
import { ReportsPageContent } from '@/components/reports/reports-page-content';
import { WorkspaceShell } from '@/components/workspace-shell';

function isReportsSection(value: string): value is ReportsSectionId {
  return value in REPORTS_SECTION_META;
}

export default function OrgReportsSectionPage() {
  const params = useParams<{ orgSlug: string; section: string }>();
  if (!isReportsSection(params.section)) {
    notFound();
  }

  const meta = REPORTS_SECTION_META[params.section];

  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title={meta.title}
      permission="reports.read"
      description={meta.description}
    >
      {({ org, can, hasEntitlement }) => (
        <ReportsPageContent
          orgId={org.organization_id}
          orgSlug={org.slug}
          branches={org.branches}
          canExport={can('reports.export')}
          canReadFifoWac={can('inventory.stock.read') && hasEntitlement('module.inventory')}
          currencyCode={org.currency_code}
          section={params.section as ReportsSectionId}
        />
      )}
    </WorkspaceShell>
  );
}
