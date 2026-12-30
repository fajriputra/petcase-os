'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { CheckboxField } from '@/components/ui/checkbox-field';
import { Combobox } from '@/components/ui/combobox';
import { Drawer } from '@/components/ui/drawer';
import { Alert } from '@/components/ui/feedback';
import { CodeInput, CurrencyInput, Field, Input, Select } from '@/components/ui/field';
import type { SelectOption } from '@/components/ui/select.types';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { BoardingCustomTierForm } from './boarding-custom-tier-form';
import { BOARDING_ROOM_TIERS } from './pet-services.constants';
import { createBoardingRoomSchema, type BoardingRoomFormValues } from './pet-services.schemas';
import type {
  BoardingRoomItem,
  BoardingRoomTierItem,
  BoardingZoneItem,
} from './pet-services.types';

function buildRoomInitialValues(
  room: BoardingRoomItem | null,
  defaultZoneId?: string | null,
  defaultTierRate?: string | null,
): BoardingRoomFormValues {
  if (!room) {
    const parsedDefault = defaultTierRate ? Number(defaultTierRate) : NaN;
    return {
      code: '',
      zone_id: defaultZoneId ?? '',
      name: '',
      room_tier: 'STANDARD',
      daily_rate:
        Number.isFinite(parsedDefault) && parsedDefault > 0 ? String(Math.round(parsedDefault)) : '',
      is_active: true,
    };
  }
  const parsedRate = Number(room.daily_rate);
  return {
    code: room.code,
    zone_id: room.zone_id ?? '',
    name: room.name,
    room_tier: room.room_tier,
    daily_rate: Number.isFinite(parsedRate) ? String(Math.round(parsedRate)) : room.daily_rate,
    is_active: room.is_active,
  };
}

export function BoardingRoomDrawer({
  open,
  room,
  defaultZoneId,
  zones,
  orgId,
  branchId,
  onClose,
}: {
  open: boolean;
  room: BoardingRoomItem | null;
  defaultZoneId?: string | null;
  zones: BoardingZoneItem[];
  orgId: string;
  branchId: string | undefined;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const isEdit = Boolean(room);
  const [serverError, setServerError] = useState<string | null>(null);
  const [showCustomTier, setShowCustomTier] = useState(false);
  const [customTierName, setCustomTierName] = useState('');
  const [customTierRate, setCustomTierRate] = useState('');
  const syncedKeyRef = useRef('');

  const tiersQuery = useQuery({
    queryKey: ['boarding-room-tiers', orgId, branchId],
    enabled: Boolean(open && branchId),
    queryFn: async () =>
      (
        await apiRequest<BoardingRoomTierItem[]>('/boarding/room-tiers', {
          organizationId: orgId,
          branchId,
        })
      ).data,
  });

  const form = useZodForm(createBoardingRoomSchema, buildRoomInitialValues(room, defaultZoneId));
  const resetForm = form.reset;
  const setFormValue = form.setValue;
  const appliedTierDefaultRef = useRef(false);

  useEffect(() => {
    if (!open) {
      syncedKeyRef.current = '';
      appliedTierDefaultRef.current = false;
      setServerError(null);
      setShowCustomTier(false);
      setCustomTierName('');
      setCustomTierRate('');
      return;
    }
    const key = room
      ? `edit:${room.id}:${room.code}:${room.name}:${room.zone_id ?? ''}:${room.room_tier}:${room.daily_rate}:${room.is_active}`
      : `create:${defaultZoneId ?? ''}`;
    if (syncedKeyRef.current !== key) {
      syncedKeyRef.current = key;
      appliedTierDefaultRef.current = false;
      setServerError(null);
      setShowCustomTier(false);
      setCustomTierName('');
      setCustomTierRate('');
      const matchedDefaultTier = !room
        ? tiersQuery.data?.find((t) => t.code === 'STANDARD')
        : undefined;
      if (matchedDefaultTier?.default_daily_rate) {
        appliedTierDefaultRef.current = true;
      }
      resetForm(
        buildRoomInitialValues(room, defaultZoneId, matchedDefaultTier?.default_daily_rate),
      );
    }
  }, [open, room, defaultZoneId, resetForm, tiersQuery.data]);

  useEffect(() => {
    if (!open || room || appliedTierDefaultRef.current || !tiersQuery.data) return;
    const matched = tiersQuery.data.find((t) => t.code === form.values.room_tier);
    if (matched?.default_daily_rate && !form.values.daily_rate.trim()) {
      const parsed = Number(matched.default_daily_rate);
      if (Number.isFinite(parsed) && parsed > 0) {
        setFormValue('daily_rate', String(Math.round(parsed)));
      }
    }
    appliedTierDefaultRef.current = true;
  }, [open, room, tiersQuery.data, form.values.room_tier, form.values.daily_rate, setFormValue]);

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

  const zoneOptions = useMemo<SelectOption[]>(() => {
    const opts: SelectOption[] = [{ value: '', label: 'Tanpa Zona (Kamar Mandiri)' }];
    for (const z of zones) {
      const isCurrentRoomZone = room?.zone_id === z.id;
      const isFull = z.max_rooms !== null && z.room_count >= z.max_rooms && !isCurrentRoomZone;
      const isDisabled = (!z.is_active && !isCurrentRoomZone) || isFull;
      const capLabel =
        z.max_rooms !== null
          ? isFull
            ? `Penuh · ${z.room_count}/${z.max_rooms}`
            : `${z.room_count}/${z.max_rooms} kamar`
          : `${z.room_count} kamar`;
      const inactiveTag = !z.is_active ? ' · Nonaktif' : '';
      opts.push({
        value: z.id,
        label: `${z.name} (${capLabel}${inactiveTag})`,
        disabled: isDisabled,
      });
    }
    return opts;
  }, [zones, room?.zone_id]);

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

  const saveMut = useMutation({
    mutationFn: async (vals: BoardingRoomFormValues) => {
      const nextZoneId = vals.zone_id?.trim() ? vals.zone_id.trim() : null;
      if (room) {
        await apiRequest(`/boarding-rooms/${room.id}`, {
          method: 'PATCH',
          organizationId: orgId,
          branchId,
          body: {
            code: vals.code.trim() || undefined,
            zone_id: nextZoneId,
            name: vals.name.trim(),
            room_tier: vals.room_tier,
            daily_rate: vals.daily_rate,
            is_active: vals.is_active,
          },
        });
        return;
      }

      await apiRequest('/boarding-rooms', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          code: vals.code.trim() || undefined,
          zone_id: nextZoneId,
          name: vals.name.trim(),
          room_tier: vals.room_tier,
          daily_rate: vals.daily_rate,
        },
      });
    },
    onSuccess: async () => {
      setServerError(null);
      toast.success(
        isEdit
          ? 'Unit kamar penitipan berhasil diperbarui.'
          : 'Unit kamar penitipan baru berhasil ditambahkan.',
      );
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['boarding-rooms', orgId, branchId] }),
        qc.invalidateQueries({ queryKey: ['boarding-zones', orgId, branchId] }),
      ]);
      syncedKeyRef.current = '';
      onClose();
    },
    onError: (err) => {
      setServerError(
        describeApiError(
          err,
          isEdit ? 'Gagal memperbarui kamar penitipan.' : 'Gagal menambahkan kamar penitipan.',
        ),
      );
    },
  });

  const handleClose = () => {
    if (saveMut.isPending) return;
    syncedKeyRef.current = '';
    setServerError(null);
    onClose();
  };

  const formId = 'boarding-room-drawer-form';

  return (
    <Drawer
      open={open}
      onClose={handleClose}
      size="md"
      title={isEdit ? `Ubah Unit Kamar — ${room?.name ?? ''}` : 'Tambah Unit Kamar Penitipan'}
      description="Atur zona, nama unit, kelas kamar, serta tarif harian penitipan hewan."
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            disabled={saveMut.isPending}
            onClick={handleClose}
          >
            Batal
          </Button>
          <Button
            type="submit"
            form={formId}
            loading={saveMut.isPending}
            loadingText="Menyimpan…"
            disabled={!branchId}
          >
            {isEdit ? 'Simpan Perubahan' : 'Simpan Kamar'}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        className="space-y-4"
        onSubmit={form.handleSubmit((vals) => {
          setServerError(null);
          saveMut.mutate(vals);
        })}
      >
        {serverError && <Alert tone="danger">{serverError}</Alert>}

        <Field
          label="Zona / Ruang Penitipan"
          error={form.errors.zone_id}
          hint="Pilih zona tempat unit kamar ini berada. Zona penuh tidak dapat dipilih."
        >
          <Select
            value={form.values.zone_id ?? ''}
            hasError={Boolean(form.errors.zone_id)}
            placeholder="Pilih zona penitipan…"
            options={zoneOptions}
            onChange={(e) => form.setValue('zone_id', e.target.value)}
          />
        </Field>

        <Field
          label="Kode Kamar (Opsional)"
          error={form.errors.code}
          hint="Opsional — otomatis dibuat dari kelas & nama kamar (mis. STD-NMA-001)."
        >
          <CodeInput
            mode="upper"
            value={form.values.code}
            hasError={Boolean(form.errors.code)}
            onValueChange={(v) => form.setValue('code', v)}
            placeholder="mis. STD-NMA-001 (kosongkan untuk otomatis)"
          />
        </Field>

        <Field label="Nama Kamar" error={form.errors.name} required>
          <Input
            value={form.values.name}
            hasError={Boolean(form.errors.name)}
            onChange={(e) => form.setValue('name', e.target.value)}
            placeholder="Contoh: Cat Condo 01"
          />
        </Field>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-[13px] font-medium text-ink">
              Kelas / Tipe Kamar <span className="text-danger-600">*</span>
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

        <Field label="Tarif Harian (IDR)" error={form.errors.daily_rate} required>
          <CurrencyInput
            placeholder="Contoh: 150000"
            value={form.values.daily_rate}
            hasError={Boolean(form.errors.daily_rate)}
            onValueChange={(v) => form.setValue('daily_rate', v)}
          />
        </Field>

        {isEdit && room && (
          <div className="rounded-xl border border-line bg-paper/45 p-3.5">
            <CheckboxField
              name="room_is_active"
              label="Kamar aktif dan tersedia untuk check-in"
              description={
                room.is_occupied
                  ? `Tidak dapat dinonaktifkan karena sedang ditempati oleh ${room.active_pet_name ?? 'hewan'}.`
                  : 'Kamar nonaktif tidak dapat dipilih saat proses check-in tamu.'
              }
              checked={Boolean(form.values.is_active)}
              disabled={Boolean(room.is_occupied)}
              onChange={(e) => form.setValue('is_active', e.target.checked)}
            />
          </div>
        )}
      </form>
    </Drawer>
  );
}
