'use client';

import { useQuery } from '@tanstack/react-query';
import { CustomerForm } from '@/components/customers/customer-form';
import type { CustomerItem } from '@/components/customers/customers.types';
import { Skeleton } from '@/components/ui/feedback';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { apiRequest } from '@/lib/api-client';

export function EditCustomerPageContent({
  orgId,
  orgSlug,
  customerId,
}: {
  orgId: string;
  orgSlug: string;
  customerId: string;
}) {
  const detailQuery = useQuery({
    queryKey: ['customers', orgId, 'detail', customerId],
    queryFn: async () =>
      (await apiRequest<CustomerItem>(`/customers/${customerId}`, { organizationId: orgId })).data,
  });

  if (detailQuery.isLoading) {
    return (
      <FormPageLayout
        backHref={`/org/${orgSlug}/customers`}
        backLabel="Kembali ke daftar pelanggan"
      >
        <div className="space-y-3">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      </FormPageLayout>
    );
  }

  return (
    <CustomerForm orgId={orgId} orgSlug={orgSlug} editingCustomer={detailQuery.data ?? null} />
  );
}
