'use client';

import { useQuery } from '@tanstack/react-query';
import { QrCode } from 'lucide-react';
import type { PublicDirectoryBranch } from '@/components/public/public.types';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { apiRequest } from '@/lib/api-client';
import { tenantQueryKey } from '@/lib/query-keys';
import { BranchPromoKitPanel } from './branch-promo-kit-panel';

export function EcommercePromoKitTab({
  orgId,
  branchId,
}: {
  orgId: string;
  branchId: string | undefined;
}) {
  const profileQuery = useQuery({
    queryKey: tenantQueryKey(orgId, branchId ?? null, 'ecommerce-profile'),
    enabled: Boolean(branchId),
    queryFn: async () =>
      (
        await apiRequest<PublicDirectoryBranch | null>('/ecommerce/store-profile', {
          organizationId: orgId,
          branchId,
        })
      ).data,
  });

  if (profileQuery.isLoading) return <Skeleton className="h-64 w-full" />;
  if (profileQuery.isError) {
    return <ErrorState error={profileQuery.error} onRetry={() => void profileQuery.refetch()} />;
  }
  if (!profileQuery.data) {
    return (
      <EmptyState
        framed
        icon={<QrCode className="h-5 w-5" aria-hidden="true" />}
        title="Profil etalase cabang belum tersedia"
        description="Simpan pengaturan di menu Profil Toko & Galeri terlebih dahulu untuk mencetak poster QR dan widget embed."
      />
    );
  }

  return <BranchPromoKitPanel profile={profileQuery.data} />;
}
