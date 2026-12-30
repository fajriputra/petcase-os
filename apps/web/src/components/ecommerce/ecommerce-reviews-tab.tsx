'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageSquareHeart, RefreshCw, Search, Send, Star, X } from 'lucide-react';
import { useState } from 'react';
import type { BranchReviewItem } from '@/components/public/public.types';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';
import { GoogleReviewsSyncPanel } from './google-reviews-sync-panel';

export function EcommerceReviewsTab({
  orgId,
  branchId,
  canManage,
}: {
  orgId: string;
  branchId: string | undefined;
  canManage: boolean;
}) {
  const queryClient = useQueryClient();
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [syncPanelOpen, setSyncPanelOpen] = useState(false);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const pagination = useServerPagination(5, debouncedSearch);

  const query = useQuery({
    queryKey: [
      ...tenantQueryKey(orgId, branchId ?? null, 'ecommerce-reviews'),
      debouncedSearch,
      pagination.page,
      pagination.pageSize,
    ],
    enabled: Boolean(branchId),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      return apiRequest<BranchReviewItem[]>(`/ecommerce/reviews?${qs.toString()}`, {
        organizationId: orgId,
        branchId,
      });
    },
  });

  const replyMutation = useMutation({
    mutationFn: ({ id, replyText }: { id: string; replyText: string }) =>
      apiRequest(`/ecommerce/reviews/${id}/reply`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: { reply_text: replyText },
      }),
    onSuccess: (_res, vars) => {
      setReplyDrafts((prev) => ({ ...prev, [vars.id]: '' }));
      toast.success('Balasan ulasan berhasil diterbitkan.');
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, branchId ?? null, 'ecommerce-reviews'),
      });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal mengirim balasan ulasan.')),
  });

  const reviews = query.data?.data ?? [];
  const meta = pagination.resolveMeta(query.data?.meta, reviews.length);

  if (query.isLoading && reviews.length === 0) return <Skeleton className="h-56 w-full" />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;

  return (
    <div className="space-y-6">
      {syncPanelOpen && (
        <GoogleReviewsSyncPanel orgId={orgId} branchId={branchId} canManage={canManage} />
      )}
      <Panel
        title={`Ulasan Pelanggan (${meta.totalItems})`}
        description="Tanggapi ulasan pemilik hewan secara profesional untuk membangun kepercayaan publik."
        actions={
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="relative w-full sm:w-64">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
                aria-hidden="true"
              />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari pengulas atau komentar…"
                className="h-9 pl-9"
              />
            </div>
            <Button
              type="button"
              size="sm"
              variant={syncPanelOpen ? 'primary' : 'secondary'}
              iconLeft={
                syncPanelOpen ? (
                  <X className="h-3.5 w-3.5" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )
              }
              onClick={() => setSyncPanelOpen((prev) => !prev)}
            >
              {syncPanelOpen ? 'Tutup Sinkron Google' : 'Sinkron Google Reviews'}
            </Button>
          </div>
        }
      >
        {reviews.length === 0 ? (
          <EmptyState
            icon={<MessageSquareHeart className="h-5 w-5" aria-hidden="true" />}
            title={debouncedSearch.trim() ? 'Ulasan tidak ditemukan' : 'Belum ada ulasan pelanggan'}
            description={
              debouncedSearch.trim()
                ? 'Coba ubah kata kunci pencarian.'
                : 'Ulasan yang dikirim pelanggan melalui halaman publik cabang akan tampil di sini.'
            }
            compact={Boolean(debouncedSearch.trim())}
          />
        ) : (
          <div className="space-y-4">
            <div className="space-y-4">
              {reviews.map((rev) => (
                <div key={rev.id} className="rounded-xl border border-line bg-paper/30 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <p className="font-medium text-ink">{rev.customer_name}</p>
                      <Badge
                        tone={rev.verified_source_type === 'GOOGLE_REVIEWS' ? 'warn' : 'forest'}
                      >
                        {rev.verified_source_type === 'GOOGLE_REVIEWS'
                          ? 'Google Reviews'
                          : 'Ulasan Pawsnora'}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-0.5 text-warn-500">
                      {Array.from({ length: rev.rating }).map((_, idx) => (
                        <Star key={idx} className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      ))}
                    </div>
                  </div>
                  {rev.comment && <p className="mt-1 text-sm text-ink-soft">{rev.comment}</p>}
                  <p className="mt-1 text-xs text-ink-mute">{formatDateTime(rev.created_at)}</p>

                  {rev.reply_text && (
                    <div className="mt-2.5 rounded-lg border border-forest-200 bg-forest-50/50 p-3 text-xs text-ink-soft">
                      <p className="font-semibold text-forest-800">Balasan cabang:</p>
                      <p className="mt-0.5">{rev.reply_text}</p>
                    </div>
                  )}

                  {canManage && !rev.reply_text && (
                    <div className="mt-3 flex gap-2">
                      <Input
                        placeholder="Tulis balasan resmi untuk ulasan ini…"
                        value={replyDrafts[rev.id] ?? ''}
                        onChange={(e) =>
                          setReplyDrafts((prev) => ({ ...prev, [rev.id]: e.target.value }))
                        }
                      />
                      <Button
                        size="sm"
                        iconLeft={<Send className="h-3.5 w-3.5" />}
                        loading={replyMutation.isPending}
                        onClick={() => {
                          const text = (replyDrafts[rev.id] ?? '').trim();
                          if (text) replyMutation.mutate({ id: rev.id, replyText: text });
                        }}
                      >
                        Balas
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
            <div className="overflow-hidden rounded-xl border border-line bg-white">
              <TablePagination
                currentPage={meta.currentPage}
                totalPages={meta.totalPages}
                totalItems={meta.totalItems}
                pageSize={meta.pageSize}
                pageSizeOptions={[5, 10, 20]}
                onPageChange={pagination.setPage}
                onPageSizeChange={pagination.setPageSize}
              />
            </div>
          </div>
        )}
      </Panel>
    </div>
  );
}
