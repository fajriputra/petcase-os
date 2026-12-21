'use client';

import { useParams } from 'next/navigation';
import { CATALOG_CREATE_META } from '@/components/catalogs/catalogs.constants';
import { CategoryCreateForm } from '@/components/catalogs/category-create-form';
import { DiagnosisCreateForm } from '@/components/catalogs/diagnosis-create-form';
import { ProcedureCreateForm } from '@/components/catalogs/procedure-create-form';
import { ResourceCreateForm } from '@/components/catalogs/resource-create-form';
import { ServiceCreateForm } from '@/components/catalogs/service-create-form';
import { TaxRateCreateForm } from '@/components/catalogs/tax-rate-create-form';
import { UomCreateForm } from '@/components/catalogs/uom-create-form';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function NewCatalogEntryPage() {
  const params = useParams<{ orgSlug: string; kind: string }>();
  const meta = CATALOG_CREATE_META[params.kind] ?? {
    title: 'Tambah data katalog',
    permission: 'org.branch.read',
  };

  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title={meta.title}
      permission={meta.permission}
      description="Tambahkan entri baru ke katalog master."
    >
      {({ org, activeBranchId }) => {
        const orgId = org.organization_id;
        switch (params.kind) {
          case 'service':
            return (
              <ServiceCreateForm
                orgId={orgId}
                orgSlug={params.orgSlug}
                currencyCode={org.currency_code}
              />
            );
          case 'category':
            return <CategoryCreateForm orgId={orgId} orgSlug={params.orgSlug} />;
          case 'uom':
            return <UomCreateForm orgId={orgId} orgSlug={params.orgSlug} />;
          case 'tax-rate':
            return <TaxRateCreateForm orgId={orgId} orgSlug={params.orgSlug} />;
          case 'resource':
            return (
              <ResourceCreateForm
                orgId={orgId}
                orgSlug={params.orgSlug}
                branchId={activeBranchId}
              />
            );
          case 'diagnosis':
            return <DiagnosisCreateForm orgId={orgId} orgSlug={params.orgSlug} />;
          case 'procedure':
            return (
              <ProcedureCreateForm
                orgId={orgId}
                orgSlug={params.orgSlug}
                currencyCode={org.currency_code}
              />
            );
          default:
            return (
              <FormPageLayout
                backHref={`/org/${params.orgSlug}/settings/catalogs`}
                backLabel="Kembali ke katalog master"
              >
                <p className="text-sm text-ink-mute">Jenis katalog tidak dikenali.</p>
              </FormPageLayout>
            );
        }
      }}
    </WorkspaceShell>
  );
}
