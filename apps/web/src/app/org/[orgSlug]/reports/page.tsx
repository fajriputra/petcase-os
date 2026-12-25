'use client';

import { useParams } from 'next/navigation';
import { FifoWacValuationPanel } from '@/components/reports/fifo-wac-valuation-panel';
import { ReportsPageContent } from '@/components/reports/reports-page-content';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function OrgReportsPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Laporan BI & ekspor data"
      permission="reports.read"
      description="Analitik performa lintas cabang, valuasi inventaris dengan reservasi stok, dan ekspor berkas Excel/CSV."
    >
      {({ org, can, hasEntitlement }) => (
        <div className="space-y-6">
          <ReportsPageContent orgId={org.organization_id} canExport={can('reports.export')} />
          {can('inventory.stock.read') && hasEntitlement('module.inventory') && (
            <FifoWacValuationPanel orgId={org.organization_id} />
          )}
        </div>
      )}
    </WorkspaceShell>
  );
}
