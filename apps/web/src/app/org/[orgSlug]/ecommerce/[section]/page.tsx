'use client';

import { notFound, useParams } from 'next/navigation';
import {
  ECOMMERCE_SECTION_META,
  type EcommerceSectionId,
} from '@/components/ecommerce/ecommerce.constants';
import { EcommercePageContent } from '@/components/ecommerce/ecommerce-page-content';
import { WorkspaceShell } from '@/components/workspace-shell';

function isEcommerceSection(value: string): value is EcommerceSectionId {
  return value in ECOMMERCE_SECTION_META;
}

export default function OrgEcommerceSectionPage() {
  const params = useParams<{ orgSlug: string; section: string }>();
  if (!isEcommerceSection(params.section)) {
    notFound();
  }

  const meta = ECOMMERCE_SECTION_META[params.section];

  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title={meta.title}
      description={meta.description}
      permission={meta.permission}
    >
      {({ org, activeBranchId, activeBranchCode, can }) => (
        <EcommercePageContent
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
          branchCode={activeBranchCode}
          can={can}
          section={params.section as EcommerceSectionId}
        />
      )}
    </WorkspaceShell>
  );
}
