'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PawPrint, Scale } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Field, Input, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { ApiClientError, apiRequest, describeApiError } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import {
  DATA_PROVENANCE_LABELS,
  DATA_PROVENANCE_OPTIONS,
  PET_WEIGHT_INITIAL,
} from './patients.constants';
import { createWeightSchema, type CreateWeightValues } from './patients.schemas';
import type { PetWeightRecordItem } from './patients.types';

interface PetWeightPanelProps {
  orgId: string;
  petId: string;
  canManage: boolean;
}

export function PetWeightPanel({ orgId, petId, canManage }: PetWeightPanelProps) {
  const queryClient = useQueryClient();
  const form = useZodForm(createWeightSchema, PET_WEIGHT_INITIAL);
  const pagination = useServerPagination(10, petId);

  const weightsQuery = useQuery({
    queryKey: ['pets', orgId, 'weights', petId, pagination.page, pagination.pageSize],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      const res = await apiRequest<{ items: PetWeightRecordItem[] }>(
        `/pets/${petId}/weights?${qs.toString()}`,
        { organizationId: orgId },
      );
      return { items: res.data.items ?? [], pagination: res.meta };
    },
  });

  const mutation = useMutation({
    mutationFn: (values: CreateWeightValues) =>
      apiRequest<PetWeightRecordItem>(`/pets/${petId}/weights`, {
        method: 'POST',
        organizationId: orgId,
        body: {
          weight_kg: values.weight_kg.trim(),
          provenance: values.provenance,
        },
      }),
    onSuccess: () => {
      toast.success('Pengukuran berat badan berhasil disimpan.');
      form.reset(PET_WEIGHT_INITIAL);
      pagination.setPage(1);
      void queryClient.invalidateQueries({ queryKey: ['pets', orgId] });
      void queryClient.invalidateQueries({ queryKey: ['pets', orgId, 'weights', petId] });
      void queryClient.invalidateQueries({ queryKey: ['pets', orgId, 'detail', petId] });
    },
    onError: (err) => {
      if (err instanceof ApiClientError && err.details.length > 0) {
        for (const detail of err.details) {
          if (detail.message && (detail.field === 'weight_kg' || detail.field === 'provenance')) {
            form.setFieldError(detail.field, detail.message);
          }
        }
      }
      toast.error(describeApiError(err, 'Gagal mencatat berat badan.'));
    },
  });

  const items = weightsQuery.data?.items ?? [];
  const meta = pagination.resolveMeta(weightsQuery.data?.pagination, items.length);

  return (
    <Panel
      title="Riwayat berat badan (kg)"
      description="Disimpan sebagai desimal presisi tinggi untuk kalkulasi dosis obat."
    >
      {canManage && (
        <form
          noValidate
          onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
          className="mb-5 grid gap-3 rounded-lg border border-line bg-paper-deep/40 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
        >
          <Field label="Berat badan (kg)" htmlFor="weight_kg" required error={form.errors.weight_kg}>
            <Input
              id="weight_kg"
              inputMode="decimal"
              placeholder="Contoh: 4.35"
              invalid={Boolean(form.errors.weight_kg)}
              value={form.values.weight_kg}
              onChange={(e) => form.setValue('weight_kg', e.target.value)}
              onBlur={() => form.blur('weight_kg')}
            />
          </Field>
          <Field label="Sumber pengukuran" htmlFor="provenance" error={form.errors.provenance}>
            <Select
              placeholder="Pilih sumber pengukuran…"
              id="provenance"
              value={form.values.provenance}
              onChange={(e) =>
                form.setValue('provenance', e.target.value as CreateWeightValues['provenance'])
              }
            >
              {DATA_PROVENANCE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </Field>
          <Button type="submit" loading={mutation.isPending}>
            <Scale className="h-4 w-4" />
            Catat berat
          </Button>
        </form>
      )}

      {weightsQuery.isLoading && items.length === 0 ? (
        <p className="text-sm text-ink-soft">Memuat riwayat berat badan...</p>
      ) : items.length === 0 ? (
        <EmptyState
          compact
          icon={<PawPrint className="h-5 w-5" aria-hidden="true" />}
          title="Belum ada pengukuran berat badan"
        />
      ) : (
        <div className="overflow-hidden rounded-lg border border-line bg-white">
          <div className="divide-y divide-line">
            {items.map((w) => (
              <div
                key={w.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
              >
                <div className="flex items-center gap-3">
                  <span className="font-mono text-base font-semibold text-forest-800">
                    {Number(w.weight_kg).toFixed(2)} kg
                  </span>
                  <Badge tone={w.provenance === 'CLINICIAN_VERIFIED' ? 'forest' : 'neutral'}>
                    {DATA_PROVENANCE_LABELS[w.provenance] ?? w.provenance}
                  </Badge>
                </div>
                <div className="text-xs text-ink-muted">
                  {formatDateTime(w.measured_at)}
                  {w.recorded_by_name ? ` · oleh ${w.recorded_by_name}` : ''}
                </div>
              </div>
            ))}
          </div>
          <TablePagination
            {...meta}
            pageSizeOptions={[10, 25, 50]}
            onPageChange={pagination.setPage}
            onPageSizeChange={pagination.setPageSize}
          />
        </div>
      )}
    </Panel>
  );
}
