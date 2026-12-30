'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PawPrint, Scale } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { HardwareDevicesListResponse } from '@/components/hardware/hardware.types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { DecimalUnitInput, Field, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { ApiClientError, apiRequest, describeApiError } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { useZodForm } from '@/lib/forms/use-zod-form';
import {
  HardwareClientError,
  isWebSerialSupported,
  readWeightFromWebSerial,
} from '@/lib/hardware-bridge.client';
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
  branchId?: string;
  petId: string;
  canManage: boolean;
}

export function PetWeightPanel({ orgId, branchId, petId, canManage }: PetWeightPanelProps) {
  const queryClient = useQueryClient();
  const form = useZodForm(createWeightSchema, PET_WEIGHT_INITIAL);
  const pagination = useServerPagination(10, petId);
  const [readingScale, setReadingScale] = useState(false);
  const serialAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      serialAbortRef.current?.abort();
      serialAbortRef.current = null;
    };
  }, []);

  // Ambil konfigurasi baud_rate perangkat PET_SCALE aktif pada cabang (fallback aman ke 9600 bps)
  const scaleDevicesQuery = useQuery({
    queryKey: ['hardware-devices', orgId, branchId, 'PET_SCALE'],
    enabled: Boolean(canManage && orgId && branchId),
    retry: false,
    staleTime: 60_000,
    queryFn: async () => {
      try {
        const res = await apiRequest<HardwareDevicesListResponse>(
          '/hardware/devices?category=PET_SCALE&active_only=true',
          { organizationId: orgId, branchId },
        );
        return res.data.devices ?? [];
      } catch {
        return [];
      }
    },
  });

  const preferredScale = useMemo(() => {
    const devices = scaleDevicesQuery.data ?? [];
    return (
      devices.find((d) => d.category === 'PET_SCALE' && d.is_default_for_category) ??
      devices.find((d) => d.category === 'PET_SCALE') ??
      null
    );
  }, [scaleDevicesQuery.data]);

  const handleReadFromScale = async () => {
    if (!isWebSerialSupported()) {
      toast.info(
        'Browser ini belum mendukung WebSerial untuk timbangan USB/Serial. Gunakan Google Chrome atau Microsoft Edge desktop, atau atur perangkat di Pengaturan → Perangkat & Alat Cabang.',
      );
      return;
    }

    serialAbortRef.current?.abort();
    const controller = new AbortController();
    serialAbortRef.current = controller;

    const configuredBaud = preferredScale?.config?.baud_rate;
    const baudRate =
      typeof configuredBaud === 'number' && configuredBaud > 0 ? configuredBaud : 9600;

    setReadingScale(true);
    try {
      const reading = await readWeightFromWebSerial({
        baudRate,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      form.setValue('weight_kg', reading.formattedKg);
      form.setValue('provenance', 'CLINICIAN_VERIFIED');
      toast.success(`Berat badan terbaca dari timbangan digital: ${reading.formattedKg} kg.`);
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err instanceof HardwareClientError && err.code === 'CANCELLED') {
        toast.info(err.message);
      } else {
        const message =
          err instanceof Error
            ? err.message
            : 'Gagal membaca berat dari timbangan digital. Periksa koneksi atau konfigurasi di Pengaturan → Perangkat & Alat Cabang.';
        toast.error(message);
      }
    } finally {
      if (serialAbortRef.current === controller) {
        serialAbortRef.current = null;
      }
      if (!controller.signal.aborted) {
        setReadingScale(false);
      }
    }
  };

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
          className="mb-5 grid gap-3 rounded-lg border border-line bg-paper-deep/40 p-4 sm:grid-cols-[1.35fr_1fr_auto] sm:items-end"
        >
          <Field label="Berat badan (kg)" htmlFor="weight_kg" required error={form.errors.weight_kg}>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <DecimalUnitInput
                  id="weight_kg"
                  unit="kg"
                  maxDecimals={2}
                  placeholder="Contoh: 4.35"
                  invalid={Boolean(form.errors.weight_kg)}
                  value={form.values.weight_kg}
                  onValueChange={(v) => form.setValue('weight_kg', v)}
                  onBlur={() => form.blur('weight_kg')}
                />
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="h-10 shrink-0"
                loading={readingScale}
                loadingText="Membaca…"
                iconLeft={<Scale className="h-4 w-4 text-forest-700" aria-hidden="true" />}
                onClick={() => void handleReadFromScale()}
              >
                Ambil dari Timbangan
              </Button>
            </div>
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
