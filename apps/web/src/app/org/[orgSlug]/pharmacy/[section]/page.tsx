'use client';

import { notFound, useParams } from 'next/navigation';
import { PharmacySectionContent } from '@/components/pharmacy/pharmacy-page-content';
import {
  isPharmacySectionId,
  PHARMACY_SECTION_MAP,
} from '@/components/pharmacy/pharmacy.constants';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function PharmacySectionPage() {
  const params = useParams<{ orgSlug: string; section: string }>();

  if (!isPharmacySectionId(params.section)) {
    notFound();
  }

  const cfg = PHARMACY_SECTION_MAP[params.section];

  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title={cfg.title}
      description={cfg.description}
      permission={cfg.permission}
      entitlement="module.pharmacy"
    >
      {({ org, user, activeBranchId, can }) => {
        const branchName = org.branches.find((b) => b.id === activeBranchId)?.name ?? org.name;
        return (
          <PharmacySectionContent
            section={cfg.id}
            orgId={org.organization_id}
            orgSlug={params.orgSlug}
            branchId={activeBranchId}
            branchName={branchName}
            currentUserName={user?.full_name}
            can={can}
          />
        );
      }}
    </WorkspaceShell>
  );
}
