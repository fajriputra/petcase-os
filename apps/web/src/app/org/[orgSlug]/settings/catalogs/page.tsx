'use client';

import { useParams } from 'next/navigation';
import { WorkspaceShell } from '@/components/workspace-shell';
import { CatalogsPageContent } from '@/components/catalogs/catalogs-page-content';

export default function OrgCatalogsSettingsPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Katalog master"
      description={(label) =>
        `Kelola layanan, kategori, satuan, tarif pajak, sumber daya, dan referensi klinis ${label.toLowerCase()}.`
      }
    >
      {({ org, activeBranchId, can, hasEntitlement }) => (
        <CatalogsPageContent
          orgId={org.organization_id}
          orgSlug={params.orgSlug}
          branchId={activeBranchId}
          currencyCode={org.currency_code}
          can={can}
          hasEntitlement={hasEntitlement}
        />
      )}
    </WorkspaceShell>
  );
}
