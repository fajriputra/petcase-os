'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Award, Building2, ExternalLink, Search } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { useMobileAccumulatedRows } from '@/hooks/use-mobile-accumulated-rows';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatEnumLabel, formatMoney } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import type {
  FeaturedAdDraft,
  PlatformTenantBranchItem,
  PlatformTenantItem,
} from './platform-console.types';
import { isMfaRequiredError } from './platform-console.utils';
import { PlatformFeaturedAdEditor } from './platform-featured-ad-editor';
import { PlatformShell } from './platform-shell';

export function PlatformTenantsView() {
  const isMobile = useIsMobile();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const [editing, setEditing] = useState<FeaturedAdDraft | null>(null);
  const pagination = useServerPagination(5, debouncedSearch);

  const tenantsQuery = useQuery({
    queryKey: ['platform', 'tenants', debouncedSearch, pagination.page, pagination.pageSize],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      return apiRequest<PlatformTenantItem[]>(`/platform/tenants?${qs.toString()}`);
    },
    retry: false,
  });

  const saveFeaturedMutation = useMutation({
    mutationFn: (draft: FeaturedAdDraft) =>
      apiRequest(`/platform/tenants/${draft.orgId}/branches/${draft.branchId}/featured`, {
        method: 'PATCH',
        body: {
          is_featured: draft.isFeatured,
          featured_tagline: draft.tagline.trim() || null,
          featured_until: draft.until ? `${draft.until}T23:59:59.000Z` : null,
        },
      }),
    onSuccess: () => {
      toast.success('Status Mitra Unggulan cabang berhasil diperbarui.');
      setEditing(null);
      void queryClient.invalidateQueries({ queryKey: ['platform', 'tenants'] });
      void queryClient.invalidateQueries({ queryKey: ['platform', 'overview'] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal memperbarui Mitra Unggulan.')),
  });

  const rawTenants = tenantsQuery.data?.data ?? [];
  const tenants = useMobileAccumulatedRows(rawTenants, {
    page: pagination.page,
    filterKey: debouncedSearch,
    isMobile,
    isPlaceholderData: tenantsQuery.isPlaceholderData,
    getKey: (t) => t.id,
  });
  const meta = pagination.resolveMeta(tenantsQuery.data?.meta, rawTenants.length);

  function openEditor(org: PlatformTenantItem, branch: PlatformTenantBranchItem) {
    setEditing({
      orgId: org.id,
      branchId: branch.id,
      branchLabel: `${org.name} — ${branch.name}`,
      isFeatured: branch.is_featured,
      tagline: branch.featured_tagline ?? '',
      until: branch.featured_until ? branch.featured_until.slice(0, 10) : '',
    });
  }

  return (
    <PlatformShell
      title="Tenant & Kontrol Mitra Unggulan"
      description="Pantau seluruh bisnis terdaftar, status paket langganan, dan kelola slot promosi Mitra Unggulan (Featured Ads) secara eksklusif."
      mfaBlocked={isMfaRequiredError(tenantsQuery.error)}
    >
      {editing && (
        <PlatformFeaturedAdEditor
          draft={editing}
          saving={saveFeaturedMutation.isPending}
          onChange={setEditing}
          onCancel={() => setEditing(null)}
          onSave={() => saveFeaturedMutation.mutate(editing)}
        />
      )}

      <Panel>
        <div className="relative mb-4 max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-mute"
            aria-hidden="true"
          />
          <Input
            className="pl-9"
            placeholder="Cari bisnis, slug, nama cabang, atau kota…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {tenantsQuery.isLoading && tenants.length === 0 ? (
          <Skeleton className="h-64 w-full" />
        ) : tenantsQuery.isError && !isMfaRequiredError(tenantsQuery.error) ? (
          <ErrorState error={tenantsQuery.error} onRetry={() => void tenantsQuery.refetch()} />
        ) : tenants.length === 0 ? (
          <EmptyState
            icon={<Building2 className="h-5 w-5" aria-hidden="true" />}
            title={debouncedSearch.trim() ? 'Bisnis tidak ditemukan' : 'Belum ada bisnis terdaftar'}
            description={
              debouncedSearch.trim()
                ? 'Coba ubah kata kunci pencarian bisnis, slug, cabang, atau kota.'
                : 'Bisnis yang mendaftar akan muncul otomatis di daftar ini.'
            }
          />
        ) : (
          <div className="space-y-4">
            {tenants.map((org) => (
              <div key={org.id} className="rounded-xl border border-line bg-paper/35 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="break-words font-display text-base font-semibold text-ink">
                        {org.name}
                      </h2>
                      <Badge tone="neutral">{formatEnumLabel(org.business_type)}</Badge>
                      {org.subscription_status && (
                        <Badge
                          tone={
                            org.subscription_status === 'ACTIVE'
                              ? 'ok'
                              : org.subscription_status === 'TRIALING'
                                ? 'forest'
                                : 'warn'
                          }
                        >
                          {org.plan_name ?? org.plan_code} ·{' '}
                          {formatEnumLabel(org.subscription_status)}
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1 font-mono text-xs text-ink-mute">
                      /{org.slug} · {org.active_branches_count} cabang aktif ·{' '}
                      {org.active_staff_count} staf
                      {org.price_amount ? ` · ${formatMoney(org.price_amount)}/bln` : ''}
                    </p>
                  </div>
                </div>

                {org.branches.length > 0 && (
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {org.branches.map((br) => (
                      <div
                        key={br.id}
                        className="flex flex-col gap-2.5 rounded-lg border border-line bg-white px-3 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="break-words font-semibold text-ink">{br.name}</span>
                            <span className="font-mono text-[11px] text-ink-mute">({br.code})</span>
                            {br.is_featured && (
                              <Badge tone="ochre">
                                <Award className="mr-1 inline h-3 w-3" aria-hidden="true" />
                                Mitra Unggulan
                              </Badge>
                            )}
                            {br.is_listed && <Badge tone="forest">Publik</Badge>}
                          </div>
                          <p className="mt-0.5 break-words text-[11px] text-ink-soft">
                            {[br.city, br.province].filter(Boolean).join(', ') ||
                              'Wilayah belum diisi'}
                            {br.featured_tagline ? ` · "${br.featured_tagline}"` : ''}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {br.is_listed && (
                            <Link
                              href={`/stores/${org.slug}/${br.code}`}
                              target="_blank"
                              className="inline-flex h-7 items-center gap-1 rounded-md border border-line px-2 text-[11px] text-ink-soft hover:bg-paper-deep hover:text-ink"
                            >
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </Link>
                          )}
                          <Button
                            size="sm"
                            variant={br.is_featured ? 'secondary' : 'primary'}
                            onClick={() => openEditor(org, br)}
                          >
                            {br.is_featured ? 'Ubah Unggulan' : 'Jadikan Unggulan'}
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
            <div className="overflow-hidden rounded-xl border border-line bg-white">
              <TablePagination
                currentPage={meta.currentPage}
                totalPages={meta.totalPages}
                totalItems={meta.totalItems}
                pageSize={meta.pageSize}
                pageSizeOptions={[5, 10, 25]}
                onPageChange={pagination.setPage}
                onPageSizeChange={pagination.setPageSize}
                mobileInfinite={{
                  enabled: true,
                  loadedCount: tenants.length,
                  isLoadingMore: tenantsQuery.isFetching && pagination.page > 1,
                  onLoadMore: () => pagination.setPage(pagination.page + 1),
                }}
              />
            </div>
          </div>
        )}
      </Panel>
    </PlatformShell>
  );
}
