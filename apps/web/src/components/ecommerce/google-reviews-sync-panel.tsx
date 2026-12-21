'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Globe, RefreshCw, Save, Star } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';
import type { GoogleReviewsStatus } from './google-reviews.types';

export function GoogleReviewsSyncPanel({
  orgId,
  branchId,
  canManage,
}: {
  orgId: string;
  branchId: string | undefined;
  canManage: boolean;
}) {
  const queryClient = useQueryClient();
  const [placeId, setPlaceId] = useState('');
  const [mapsUrl, setMapsUrl] = useState('');

  const statusQuery = useQuery({
    queryKey: tenantQueryKey(orgId, branchId ?? null, 'ecommerce-google-reviews'),
    enabled: Boolean(branchId),
    queryFn: async () =>
      (
        await apiRequest<GoogleReviewsStatus>('/ecommerce/google-reviews', {
          organizationId: orgId,
          branchId,
        })
      ).data,
  });

  useEffect(() => {
    if (statusQuery.data) {
      setPlaceId(statusQuery.data.google_place_id ?? '');
      setMapsUrl(statusQuery.data.google_maps_url ?? '');
    }
  }, [statusQuery.data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      apiRequest<GoogleReviewsStatus>('/ecommerce/google-reviews/config', {
        method: 'PUT',
        organizationId: orgId,
        branchId,
        body: {
          google_place_id: placeId.trim(),
          google_maps_url: mapsUrl.trim() || undefined,
        },
      }),
    onSuccess: () => {
      toast.success('Google Place ID cabang berhasil disimpan.');
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, branchId ?? null, 'ecommerce-google-reviews'),
      });
    },
    onError: (err) =>
      toast.error(describeApiError(err, 'Gagal menyimpan konfigurasi Google Reviews.')),
  });

  const syncMutation = useMutation({
    mutationFn: () =>
      apiRequest<GoogleReviewsStatus & { imported_count: number }>(
        '/ecommerce/google-reviews/sync',
        {
          method: 'POST',
          organizationId: orgId,
          branchId,
          body: {},
        },
      ),
    onSuccess: (res) => {
      if (!res.data.api_key_configured) {
        toast.info(res.data.message);
      } else {
        toast.success(
          `Sinkronisasi Google Reviews selesai (${res.data.imported_count} ulasan baru diimpor).`,
        );
      }
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, branchId ?? null, 'ecommerce-google-reviews'),
      });
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, branchId ?? null, 'ecommerce-reviews'),
      });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menyinkronkan Google Reviews.')),
  });

  const status = statusQuery.data;

  return (
    <Panel
      title="Sinkronisasi Google Reviews Cabang"
      description="Hubungkan Google Place ID cabang untuk menarik rating & ulasan Google berdampingan dengan ulasan terverifikasi PetCare OS."
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-paper/45 px-4 py-3 text-xs">
          <div className="flex items-center gap-2 text-ink-soft">
            <Globe className="h-4 w-4 text-forest-700" aria-hidden="true" />
            <span>{status?.message ?? 'Memuat status koneksi Google Reviews…'}</span>
          </div>
          <div className="flex items-center gap-2">
            {status?.google_rating != null && (
              <Badge tone="ok">
                <span className="inline-flex items-center gap-1">
                  <Star className="h-3 w-3 fill-current" />
                  {status.google_rating.toFixed(1)} ({status.google_review_count ?? 0})
                </span>
              </Badge>
            )}
            <Badge tone={status?.api_key_configured ? 'ok' : 'warn'}>
              {status?.api_key_configured ? 'Google Places LIVE' : 'Menunggu API Key'}
            </Badge>
          </div>
        </div>

        {canManage && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Google Place ID Cabang" htmlFor="google-place-id">
              <Input
                id="google-place-id"
                value={placeId}
                onChange={(e) => setPlaceId(e.target.value)}
                placeholder="Contoh: ChIJN1t_tDeuEmsRUsoyG83frY4"
              />
            </Field>
            <Field label="Tautan Google Maps (opsional)" htmlFor="google-maps-url">
              <Input
                id="google-maps-url"
                value={mapsUrl}
                onChange={(e) => setMapsUrl(e.target.value)}
                placeholder="https://maps.google.com/?cid=..."
              />
            </Field>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-ink-mute">
            {status?.last_synced_at
              ? `Terakhir disinkronkan: ${formatDateTime(status.last_synced_at)}`
              : 'Belum pernah disinkronkan.'}
          </p>
          {canManage && (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={!placeId.trim()}
                loading={saveMutation.isPending}
                iconLeft={<Save className="h-3.5 w-3.5" />}
                onClick={() => saveMutation.mutate()}
              >
                Simpan Place ID
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={!status?.configured}
                loading={syncMutation.isPending}
                iconLeft={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={() => syncMutation.mutate()}
              >
                Sinkronkan Google Reviews
              </Button>
            </div>
          )}
        </div>
      </div>
    </Panel>
  );
}
