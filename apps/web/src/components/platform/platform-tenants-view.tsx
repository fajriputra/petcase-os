'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Award,
  BookOpenCheck,
  Building2,
  CalendarClock,
  Copy,
  ExternalLink,
  Save,
  ScrollText,
  Search,
  ShieldCheck,
} from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { CheckboxField, Input, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { useMobileAccumulatedRows } from '@/hooks/use-mobile-accumulated-rows';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatEnumLabel, formatMoney } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import {
  PLATFORM_TENANT_BUSINESS_TYPE_OPTIONS,
  PLATFORM_TENANT_SUB_STATUS_OPTIONS,
} from './platform-console.constants';
import type {
  FeaturedAdDraft,
  PlatformTenantBranchItem,
  PlatformTenantItem,
} from './platform-console.types';
import {
  formatRemainingCountdown,
  getTodayWibDateInput,
  isMfaRequiredError,
} from './platform-console.utils';
import { PlatformFeaturedAdEditor } from './platform-featured-ad-editor';
import { PlatformShell } from './platform-shell';

export function PlatformTenantsView() {
  const isMobile = useIsMobile();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const initialStatus = searchParams.get('status') ?? '';
  const initialFeatured = searchParams.get('featured') === 'true';

  const [search, setSearch] = useState('');
  const [businessType, setBusinessType] = useState('');
  const [subscriptionStatus, setSubscriptionStatus] = useState(initialStatus);
  const [featuredOnly, setFeaturedOnly] = useState(initialFeatured);
  const [editing, setEditing] = useState<FeaturedAdDraft | null>(null);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [togglingAutoPublishOrgId, setTogglingAutoPublishOrgId] = useState<string | null>(null);

  useEffect(() => {
    const paramStatus = searchParams.get('status');
    const paramFeatured = searchParams.get('featured');
    if (paramStatus !== null) setSubscriptionStatus(paramStatus);
    if (paramFeatured !== null) setFeaturedOnly(paramFeatured === 'true');
  }, [searchParams]);

  const debouncedSearch = useDebouncedValue(search, 300);
  const filterKey = `${debouncedSearch}|${businessType}|${subscriptionStatus}|${featuredOnly}`;
  const pagination = useServerPagination(5, filterKey);

  const tenantsQuery = useQuery({
    queryKey: [
      'platform',
      'tenants',
      debouncedSearch,
      businessType,
      subscriptionStatus,
      featuredOnly,
      pagination.page,
      pagination.pageSize,
    ],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      if (businessType) qs.set('business_type', businessType);
      if (subscriptionStatus) qs.set('subscription_status', subscriptionStatus);
      if (featuredOnly) qs.set('featured_only', 'true');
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
          featured_tagline: draft.isFeatured ? draft.tagline.trim() || null : null,
          featured_until:
            draft.isFeatured && draft.until ? `${draft.until}T23:59:59+07:00` : null,
        },
      }),
    onSuccess: () => {
      toast.success('Status Mitra Unggulan cabang berhasil diperbarui.');
      setEditing(null);
      setEditorError(null);
      void queryClient.invalidateQueries({ queryKey: ['platform', 'tenants'] });
      void queryClient.invalidateQueries({ queryKey: ['platform', 'overview'] });
    },
    onError: (err) => {
      const msg = describeApiError(err, 'Gagal memperbarui Mitra Unggulan.');
      setEditorError(msg);
      toast.error(msg);
    },
  });

  const toggleAutoPublishMutation = useMutation({
    mutationFn: ({ orgId, enabled }: { orgId: string; orgName: string; enabled: boolean }) => {
      setTogglingAutoPublishOrgId(orgId);
      return apiRequest<{ id: string; auto_publish_articles: boolean }>(
        `/platform/tenants/${orgId}/auto-publish-articles`,
        {
          method: 'PATCH',
          body: { enabled },
        },
      );
    },
    onSuccess: (_res, vars) => {
      toast.success(
        vars.enabled
          ? `Auto-Publish Artikel diaktifkan untuk ${vars.orgName}. Artikel bisnis ini kini langsung terbit ke /guides tanpa antrean moderasi.`
          : `Auto-Publish Artikel dinonaktifkan untuk ${vars.orgName}. Artikel baru akan masuk antrean moderasi default.`,
      );
      void queryClient.invalidateQueries({ queryKey: ['platform', 'tenants'] });
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal memperbarui pengaturan Auto-Publish Artikel.'));
    },
    onSettled: () => setTogglingAutoPublishOrgId(null),
  });

  const rawTenants = tenantsQuery.data?.data ?? [];
  const tenants = useMobileAccumulatedRows(rawTenants, {
    page: pagination.page,
    filterKey,
    isMobile,
    isPlaceholderData: tenantsQuery.isPlaceholderData,
    getKey: (t) => t.id,
  });
  const meta = pagination.resolveMeta(tenantsQuery.data?.meta, rawTenants.length);

  function openEditor(org: PlatformTenantItem, branch: PlatformTenantBranchItem) {
    setEditorError(null);
    setEditing({
      orgId: org.id,
      branchId: branch.id,
      branchLabel: `${org.name} — ${branch.name}`,
      cityLabel: [branch.city, branch.province].filter(Boolean).join(', '),
      isFeatured: branch.is_featured,
      tagline: branch.featured_tagline ?? '',
      until: branch.featured_until ? branch.featured_until.slice(0, 10) : '',
    });
  }

  function handleSaveFeatured() {
    if (!editing) return;
    if (editing.isFeatured && editing.tagline.trim().length > 180) {
      setEditorError('Tagline promosi maksimal 180 karakter.');
      return;
    }
    if (editing.isFeatured && editing.until) {
      const todayWib = getTodayWibDateInput();
      if (editing.until < todayWib) {
        setEditorError('Tanggal masa berlaku tidak boleh di masa lalu.');
        return;
      }
    }
    setEditorError(null);
    saveFeaturedMutation.mutate(editing);
  }

  async function handleCopyOrgId(org: PlatformTenantItem) {
    try {
      await navigator.clipboard.writeText(org.id);
      toast.success(`Org ID ${org.name} disalin ke papan klip.`);
    } catch {
      toast.error('Tidak dapat menyalin Org ID ke papan klip.');
    }
  }

  const hasFilters = Boolean(
    debouncedSearch.trim() || businessType || subscriptionStatus || featuredOnly,
  );

  return (
    <PlatformShell
      title="Tenant & Kontrol Mitra Unggulan"
      description="Pantau seluruh bisnis terdaftar, status paket langganan, dan kelola slot promosi Mitra Unggulan (Featured Ads) secara eksklusif."
      mfaBlocked={isMfaRequiredError(tenantsQuery.error)}
    >
      <Drawer
        open={Boolean(editing)}
        onClose={() => {
          if (!saveFeaturedMutation.isPending) {
            setEditing(null);
            setEditorError(null);
          }
        }}
        title="Atur Promosi Mitra Unggulan"
        description={editing?.branchLabel}
        size="md"
        footer={
          editing ? (
            <>
              <Button
                type="button"
                variant="secondary"
                disabled={saveFeaturedMutation.isPending}
                onClick={() => {
                  setEditing(null);
                  setEditorError(null);
                }}
              >
                Batal
              </Button>
              <Button
                type="button"
                iconLeft={<Save className="h-3.5 w-3.5" aria-hidden="true" />}
                loading={saveFeaturedMutation.isPending}
                onClick={handleSaveFeatured}
              >
                Simpan Status Unggulan
              </Button>
            </>
          ) : undefined
        }
      >
        {editing && (
          <PlatformFeaturedAdEditor
            draft={editing}
            saving={saveFeaturedMutation.isPending}
            error={editorError}
            onChange={(next) => {
              setEditorError(null);
              setEditing(next);
            }}
          />
        )}
      </Drawer>

      <Panel>
        <div className="mb-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative sm:col-span-2">
              <Search
                className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-mute"
                aria-hidden="true"
              />
              <Input
                className="pl-9"
                placeholder="Cari bisnis, slug, Org ID, cabang, atau kota…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Select
              aria-label="Filter tipe bisnis"
              value={businessType}
              options={[...PLATFORM_TENANT_BUSINESS_TYPE_OPTIONS]}
              onChange={(e) => setBusinessType(e.target.value)}
            />
            <Select
              aria-label="Filter status langganan"
              value={subscriptionStatus}
              options={[...PLATFORM_TENANT_SUB_STATUS_OPTIONS]}
              onChange={(e) => setSubscriptionStatus(e.target.value)}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <CheckboxField
              name="filter-featured-only"
              label="Hanya Mitra Unggulan"
              checked={featuredOnly}
              onChange={(e) => setFeaturedOnly(e.target.checked)}
            />
            {hasFilters && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setSearch('');
                  setBusinessType('');
                  setSubscriptionStatus('');
                  setFeaturedOnly(false);
                }}
              >
                Reset Filter
              </Button>
            )}
          </div>
        </div>

        {tenantsQuery.isLoading && tenants.length === 0 ? (
          <Skeleton className="h-64 w-full" />
        ) : tenantsQuery.isError && !isMfaRequiredError(tenantsQuery.error) ? (
          <ErrorState error={tenantsQuery.error} onRetry={() => void tenantsQuery.refetch()} />
        ) : tenants.length === 0 ? (
          <EmptyState
            icon={<Building2 className="h-5 w-5" aria-hidden="true" />}
            title={hasFilters ? 'Bisnis tidak ditemukan' : 'Belum ada bisnis terdaftar'}
            description={
              hasFilters
                ? 'Coba ubah filter tipe bisnis, status langganan, atau kata kunci pencarian.'
                : 'Bisnis yang mendaftar akan muncul otomatis di daftar ini.'
            }
          />
        ) : (
          <div className="space-y-4">
            {tenants.map((org) => (
              <div key={org.id} className="rounded-xl border border-line bg-paper/35 p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="break-words font-display text-base font-semibold text-ink">
                        {org.name}
                      </h2>
                      <Badge tone="neutral">{formatEnumLabel(org.business_type)}</Badge>
                      {org.status !== 'ACTIVE' && (
                        <Badge tone="danger">{formatEnumLabel(org.status)}</Badge>
                      )}
                      {org.subscription_status && (
                        <Badge
                          tone={
                            org.subscription_status === 'ACTIVE'
                              ? 'ok'
                              : org.subscription_status === 'TRIALING'
                                ? 'forest'
                                : org.subscription_status === 'SUSPENDED'
                                  ? 'danger'
                                  : 'warn'
                          }
                        >
                          {org.plan_name ?? org.plan_code} ·{' '}
                          {formatEnumLabel(org.subscription_status)}
                        </Badge>
                      )}
                      <Badge tone={org.auto_publish_articles ? 'ok' : 'neutral'}>
                        <BookOpenCheck className="mr-1 inline h-3 w-3" aria-hidden="true" />
                        {org.auto_publish_articles
                          ? 'Auto-Publish Artikel: Aktif'
                          : 'Artikel: Moderasi Default'}
                      </Badge>
                    </div>
                    <p className="mt-1 font-mono text-xs text-ink-mute">
                      /{org.slug} · {org.active_branches_count} cabang aktif ·{' '}
                      {org.active_staff_count} staf
                      {org.price_amount ? ` · ${formatMoney(org.price_amount)}/bln` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      size="sm"
                      variant={org.auto_publish_articles ? 'secondary' : 'primary'}
                      loading={togglingAutoPublishOrgId === org.id}
                      iconLeft={<BookOpenCheck className="h-3.5 w-3.5" aria-hidden="true" />}
                      onClick={() =>
                        toggleAutoPublishMutation.mutate({
                          orgId: org.id,
                          orgName: org.name,
                          enabled: !org.auto_publish_articles,
                        })
                      }
                    >
                      {org.auto_publish_articles
                        ? 'Nonaktifkan Auto-Publish'
                        : 'Aktifkan Auto-Publish Artikel'}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      iconLeft={<Copy className="h-3.5 w-3.5" />}
                      onClick={() => void handleCopyOrgId(org)}
                    >
                      Salin Org ID
                    </Button>
                    <Link
                      href={`/platform/diagnostics/new?orgId=${org.id}`}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-line bg-white px-2.5 text-xs font-medium text-ink-soft transition-colors hover:border-forest-600 hover:bg-paper-deep hover:text-ink"
                    >
                      <ShieldCheck className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
                      <span>Diagnostik</span>
                    </Link>
                    <Link
                      href={`/platform/audit-logs?orgId=${org.id}`}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-line bg-white px-2.5 text-xs font-medium text-ink-soft transition-colors hover:border-forest-600 hover:bg-paper-deep hover:text-ink"
                    >
                      <ScrollText className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
                      <span>Log Audit</span>
                    </Link>
                  </div>
                </div>

                {org.branches.length > 0 && (
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {org.branches.map((br) => {
                      const untilCountdown =
                        br.is_featured && br.featured_until
                          ? formatRemainingCountdown(br.featured_until)
                          : null;
                      return (
                        <div
                          key={br.id}
                          className="flex flex-col gap-2.5 rounded-lg border border-line bg-white px-3 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="break-words font-semibold text-ink">{br.name}</span>
                              <span className="font-mono text-[11px] text-ink-mute">
                                ({br.code})
                              </span>
                              {!br.is_active && <Badge tone="neutral">Nonaktif</Badge>}
                              {br.is_featured && (
                                <Badge tone="ochre">
                                  <Award className="mr-1 inline h-3 w-3" aria-hidden="true" />
                                  Mitra Unggulan
                                </Badge>
                              )}
                              {br.is_listed && <Badge tone="forest">Publik</Badge>}
                              {untilCountdown && (
                                <Badge tone={untilCountdown.urgent ? 'warn' : 'neutral'}>
                                  <CalendarClock
                                    className="mr-1 inline h-3 w-3"
                                    aria-hidden="true"
                                  />
                                  {untilCountdown.label}
                                </Badge>
                              )}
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
                                aria-label={`Buka profil publik ${br.name}`}
                                className="inline-flex h-7 items-center gap-1 rounded-md border border-line px-2 text-[11px] text-ink-soft hover:bg-paper-deep hover:text-ink"
                              >
                                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                              </Link>
                            )}
                            <Button
                              size="sm"
                              variant={br.is_featured ? 'secondary' : 'primary'}
                              disabled={!br.is_active && !br.is_featured}
                              onClick={() => openEditor(org, br)}
                            >
                              {br.is_featured ? 'Ubah Unggulan' : 'Jadikan Unggulan'}
                            </Button>
                          </div>
                        </div>
                      );
                    })}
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
