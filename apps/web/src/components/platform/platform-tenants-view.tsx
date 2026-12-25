'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Award, Building2, ExternalLink, Search } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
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
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<FeaturedAdDraft | null>(null);

  const tenantsQuery = useQuery({
    queryKey: ['platform', 'tenants'],
    queryFn: async () => (await apiRequest<PlatformTenantItem[]>('/platform/tenants')).data,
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

  const filtered = (tenantsQuery.data ?? []).filter((t) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      t.name.toLowerCase().includes(q) ||
      t.slug.toLowerCase().includes(q) ||
      t.branches.some(
        (b) => b.name.toLowerCase().includes(q) || (b.city ?? '').toLowerCase().includes(q),
      )
    );
  });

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

        {tenantsQuery.isLoading ? (
          <Skeleton className="h-64 w-full" />
        ) : tenantsQuery.isError && !isMfaRequiredError(tenantsQuery.error) ? (
          <ErrorState error={tenantsQuery.error} onRetry={() => void tenantsQuery.refetch()} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Building2 className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada bisnis terdaftar"
            description="Bisnis yang mendaftar akan muncul otomatis di daftar ini."
          />
        ) : (
          <div className="space-y-4">
            {filtered.map((org) => (
              <div key={org.id} className="rounded-xl border border-line bg-paper/35 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-base font-semibold text-ink">{org.name}</h2>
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
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-white px-3 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-ink">{br.name}</span>
                            <span className="font-mono text-[11px] text-ink-mute">({br.code})</span>
                            {br.is_featured && (
                              <Badge tone="ochre">
                                <Award className="mr-1 inline h-3 w-3" aria-hidden="true" />
                                Mitra Unggulan
                              </Badge>
                            )}
                            {br.is_listed && <Badge tone="forest">Publik</Badge>}
                          </div>
                          <p className="mt-0.5 text-[11px] text-ink-soft">
                            {[br.city, br.province].filter(Boolean).join(', ') ||
                              'Wilayah belum diisi'}
                            {br.featured_tagline ? ` · "${br.featured_tagline}"` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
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
          </div>
        )}
      </Panel>
    </PlatformShell>
  );
}
