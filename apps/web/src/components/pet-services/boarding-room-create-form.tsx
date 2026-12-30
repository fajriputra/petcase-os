'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Combobox } from '@/components/ui/combobox';
import { Alert } from '@/components/ui/feedback';
import { CodeInput, CurrencyInput, Field, Input, Select } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import type { SelectOption } from '@/components/ui/select.types';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { BoardingCustomTierForm } from './boarding-custom-tier-form';
import { BOARDING_ROOM_TIERS } from './pet-services.constants';
import { createBoardingRoomSchema } from './pet-services.schemas';
import type {
  BoardingRoomCreateFormProps,
  BoardingRoomTierItem,
  BoardingZoneItem,
} from './pet-services.types';

export function BoardingRoomCreateForm({
  orgId,
  orgSlug,
  branchId,
  embedded = false,
  formId,
  hideFooter = false,
  onSubmittingChange,
  onSuccess,
  onCancel,
}: BoardingRoomCreateFormProps & {
  embedded?: boolean;
  formId?: string;
  hideFooter?: boolean;
  onSubmittingChange?: (submitting: boolean) => void;
  onSuccess?: () => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const qc = useQueryClient();
  const backHref = `/org/${orgSlug}/pet-services/boarding-rooms`;
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showCustomTier, setShowCustomTier] = useState(false);
  const [customTierName, setCustomTierName] = useState('');
  const [customTierRate, setCustomTierRate] = useState('');

  const zonesQuery = useQuery({
    queryKey: ['boarding-zones', orgId, branchId],
    enabled: Boolean(branchId),
    queryFn: async () =>
      (await apiRequest<BoardingZoneItem[]>('/boarding-zones', { organizationId: orgId, branchId }))
        .data,
  });

  const tiersQuery = useQuery({
    queryKey: ['boarding-room-tiers', orgId, branchId],
    enabled: Boolean(branchId),
    queryFn: async () =>
      (
        await apiRequest<BoardingRoomTierItem[]>('/boarding/room-tiers', {
          organizationId: orgId,
          branchId,
        })
      ).data,
  });

  const form = useZodForm(createBoardingRoomSchema, {
    code: '',
    zone_id: '',
    name: '',
    room_tier: 'STANDARD',
    daily_rate: '',
    is_active: true,
  });
  const setFormValue = form.setValue;
  const appliedTierDefaultRef = useRef(false);

  useEffect(() => {
    if (appliedTierDefaultRef.current || !tiersQuery.data) return;
    const matched = tiersQuery.data.find((t) => t.code === form.values.room_tier);
    if (matched?.default_daily_rate && !form.values.daily_rate.trim()) {
      const parsed = Number(matched.default_daily_rate);
      if (Number.isFinite(parsed) && parsed > 0) {
        setFormValue('daily_rate', String(Math.round(parsed)));
      }
    }
    appliedTierDefaultRef.current = true;
  }, [tiersQuery.data, form.values.room_tier, form.values.daily_rate, setFormValue]);

  const zoneOptions = useMemo<SelectOption[]>(() => {
    const opts: SelectOption[] = [{ value: '', label: 'Tanpa Zona (Kamar Mandiri)' }];
    for (const z of zonesQuery.data ?? []) {
      const isFull = z.max_rooms !== null && z.room_count >= z.max_rooms;
      const capLabel =
        z.max_rooms !== null
          ? isFull
            ? `Penuh · ${z.room_count}/${z.max_rooms}`
            : `${z.room_count}/${z.max_rooms} kamar`
          : `${z.room_count} kamar`;
      opts.push({
        value: z.id,
        label: `${z.name} (${capLabel}${!z.is_active ? ' · Nonaktif' : ''})`,
        disabled: !z.is_active || isFull,
      });
    }
    return opts;
  }, [zonesQuery.data]);

  const tierOptions = useMemo(() => {
    const items = tiersQuery.data;
    if (!items || items.length === 0) {
      return BOARDING_ROOM_TIERS.map((t) => ({ value: t.value, label: t.label }));
    }
    return items.map((t) => ({
      value: t.code,
      label: t.is_custom ? `${t.name} (Kustom)` : t.name,
    }));
  }, [tiersQuery.data]);

  const createTierMut = useMutation({
    mutationFn: () =>
      apiRequest<BoardingRoomTierItem>('/boarding/room-tiers', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          name: customTierName.trim(),
          ...(customTierRate.trim() ? { default_daily_rate: customTierRate.trim() } : {}),
        },
      }),
    onSuccess: async (res) => {
      toast.success(`Tipe kamar kustom '${res.data.name}' berhasil ditambahkan.`);
      await qc.invalidateQueries({ queryKey: ['boarding-room-tiers', orgId, branchId] });
      form.setValue('room_tier', res.data.code);
      if (res.data.default_daily_rate) {
        form.setValue('daily_rate', String(Math.round(Number(res.data.default_daily_rate))));
      }
      setCustomTierName('');
      setCustomTierRate('');
      setShowCustomTier(false);
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menambahkan tipe kamar kustom.')),
  });

  const createMut = useMutation({
    mutationFn: async (vals: typeof form.values) => {
      await apiRequest('/boarding-rooms', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          code: vals.code?.trim() || undefined,
          zone_id: vals.zone_id?.trim() ? vals.zone_id.trim() : null,
          name: vals.name.trim(),
          room_tier: vals.room_tier,
          daily_rate: vals.daily_rate,
        },
      });
    },
    onSuccess: async () => {
      setErrorMsg(null);
      toast.success('Kamar penitipan baru berhasil ditambahkan.');
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['boarding-rooms', orgId, branchId] }),
        qc.invalidateQueries({ queryKey: ['boarding-zones', orgId, branchId] }),
      ]);
      if (onSuccess) {
        onSuccess();
      } else {
        router.push(backHref);
      }
    },
    onError: (e: Error) => setErrorMsg(describeApiError(e, 'Gagal menambahkan kamar penitipan.')),
  });

  useEffect(() => {
    onSubmittingChange?.(createMut.isPending);
    return () => onSubmittingChange?.(false);
  }, [createMut.isPending, onSubmittingChange]);

  const formBody = (
    <form
      id={formId}
      noValidate
      className="space-y-4"
      onSubmit={form.handleSubmit((v) => createMut.mutate(v))}
    >
      {errorMsg && <Alert tone="danger">{errorMsg}</Alert>}

      <Field label="Zona / Ruang Penitipan" error={form.errors.zone_id}>
        <Select
          value={form.values.zone_id ?? ''}
          hasError={Boolean(form.errors.zone_id)}
          placeholder="Pilih zona penitipan…"
          options={zoneOptions}
          onChange={(e) => form.setValue('zone_id', e.target.value)}
        />
      </Field>

      <Field
        label="Kode kamar (Opsional)"
        error={form.errors.code}
        hint="Kosongkan untuk membuat kode otomatis dari kelas & nama kamar (mis. STD-NMA-001)."
      >
        <CodeInput
          mode="upper"
          value={form.values.code}
          hasError={Boolean(form.errors.code)}
          onValueChange={(v) => form.setValue('code', v)}
          placeholder="mis. STD-NMA-001 (kosongkan untuk otomatis)"
        />
      </Field>

      <Field label="Nama kamar" error={form.errors.name} required>
        <Input
          value={form.values.name}
          hasError={Boolean(form.errors.name)}
          onChange={(e) => form.setValue('name', e.target.value)}
          placeholder="Cat Condo Lantai 1"
        />
      </Field>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-[13px] font-medium text-ink">
            Kelas / Tipe kamar <span className="text-danger-600">*</span>
          </label>
          <button
            type="button"
            onClick={() => setShowCustomTier((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-medium text-forest-700 hover:underline"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{showCustomTier ? 'Tutup form tipe kustom' : 'Tambah tipe kamar kustom'}</span>
          </button>
        </div>
        <Combobox
          placeholder="Pilih kelas kamar…"
          searchPlaceholder="Cari tipe kamar (Standar, VIP, Kitten Nursery…)"
          value={form.values.room_tier}
          options={tierOptions}
          onValueChange={(nextCode) => {
            form.setValue('room_tier', nextCode);
            const matched = tiersQuery.data?.find((t) => t.code === nextCode);
            if (matched?.default_daily_rate) {
              form.setValue('daily_rate', String(Math.round(Number(matched.default_daily_rate))));
            }
          }}
        />
        {form.errors.room_tier && (
          <p className="text-xs text-danger-600">{form.errors.room_tier}</p>
        )}
      </div>

      {showCustomTier && (
        <BoardingCustomTierForm
          name={customTierName}
          rate={customTierRate}
          saving={createTierMut.isPending}
          onNameChange={setCustomTierName}
          onRateChange={setCustomTierRate}
          onSubmit={() => createTierMut.mutate()}
        />
      )}

      <Field label="Tarif harian (IDR)" error={form.errors.daily_rate} required>
        <CurrencyInput
          placeholder="Contoh: 150000"
          value={form.values.daily_rate}
          hasError={Boolean(form.errors.daily_rate)}
          onValueChange={(v) => form.setValue('daily_rate', v)}
        />
      </Field>

      {!hideFooter && (
        <FormPageActions
          cancelHref={backHref}
          onCancel={onCancel}
          submitLabel="Simpan kamar"
          loading={createMut.isPending}
          disabled={!branchId}
        />
      )}
    </form>
  );

  if (embedded) return formBody;

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke kamar & zona penitipan"
      title="Tambah kamar penitipan"
      description="Tambahkan kamar penitipan baru untuk cabang aktif. Anda juga dapat membuat tipe kamar kustom sendiri."
    >
      {formBody}
    </FormPageLayout>
  );
}
