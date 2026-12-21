'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageSquareHeart, Send, Star } from 'lucide-react';
import { useState } from 'react';
import type { BranchReviewItem } from '@/components/public/public.types';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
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

  const query = useQuery({
    queryKey: tenantQueryKey(orgId, branchId ?? null, 'ecommerce-reviews'),
    enabled: Boolean(branchId),
    queryFn: async () =>
      (
        await apiRequest<BranchReviewItem[]>('/ecommerce/reviews', {
          organizationId: orgId,
          branchId,
        })
      ).data,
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

  if (query.isLoading) return <Skeleton className="h-56 w-full" />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;

  const reviews = query.data ?? [];

  return (
    <div className="space-y-6">
      <GoogleReviewsSyncPanel orgId={orgId} branchId={branchId} canManage={canManage} />
      <Panel
        title={`Ulasan Pelanggan (${reviews.length})`}
        description="Tanggapi ulasan pemilik hewan secara profesional untuk membangun kepercayaan publik."
      >
        {reviews.length === 0 ? (
          <EmptyState
            icon={<MessageSquareHeart className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada ulasan pelanggan"
            description="Ulasan yang dikirim pelanggan melalui halaman publik cabang akan tampil di sini."
          />
        ) : (
          <div className="space-y-4">
            {reviews.map((rev) => (
              <div key={rev.id} className="rounded-xl border border-line bg-paper/30 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <p className="font-medium text-ink">{rev.customer_name}</p>
                    <Badge tone={rev.verified_source_type === 'GOOGLE_REVIEWS' ? 'warn' : 'forest'}>
                      {rev.verified_source_type === 'GOOGLE_REVIEWS'
                        ? 'Google Reviews'
                        : 'Ulasan PetCare OS'}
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
        )}
      </Panel>
    </div>
  );
}
