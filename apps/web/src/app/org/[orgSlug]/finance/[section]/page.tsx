'use client';

import { notFound, useParams } from 'next/navigation';
import {
  FINANCE_SECTION_META,
  type FinanceSectionId,
} from '@/components/finance/finance.constants';
import { FinancePageContent } from '@/components/finance/finance-page-content';
import { WorkspaceShell } from '@/components/workspace-shell';

function isFinanceSection(value: string): value is FinanceSectionId {
  return value in FINANCE_SECTION_META;
}

export default function FinanceSectionPage() {
  const params = useParams<{ orgSlug: string; section: string }>();
  if (!isFinanceSection(params.section)) {
    notFound();
  }

  const meta = FINANCE_SECTION_META[params.section];

  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title={meta.title}
      description={meta.description}
      permission={meta.permission}
      entitlement={meta.entitlement}
    >
      {({ org, activeBranchId, can, hasEntitlement }) => (
        <FinancePageContent
          orgId={org.organization_id}
          branchId={activeBranchId}
          can={can}
          hasEntitlement={hasEntitlement}
          section={params.section as FinanceSectionId}
        />
      )}
    </WorkspaceShell>
  );
}
