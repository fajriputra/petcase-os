'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { CheckboxField } from '@/components/ui/checkbox-field';
import { Drawer } from '@/components/ui/drawer';
import { Alert } from '@/components/ui/feedback';
import { CodeInput, Field, Input, Textarea } from '@/components/ui/field';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { boardingZoneSchema, type BoardingZoneFormValues } from './pet-services.schemas';
import type { BoardingZoneItem } from './pet-services.types';

function buildZoneInitialValues(zone?: BoardingZoneItem | null): BoardingZoneFormValues {
  if (!zone) {
    return {
      code: '',
      name: '',
      description: '',
      max_rooms: '',
      is_active: true,
    };
  }
  return {
    code: zone.code,
    name: zone.name,
    description: zone.description ?? '',
    max_rooms: zone.max_rooms !== null ? String(zone.max_rooms) : '',
    is_active: zone.is_active,
  };
}

export function BoardingZoneDrawer({
  open,
  zone,
  orgId,
  branchId,
  onClose,
}: {
  open: boolean;
  zone: BoardingZoneItem | null;
  orgId: string;
  branchId: string | undefined;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const isEdit = Boolean(zone);
  const [serverError, setServerError] = useState<string | null>(null);
  const syncedKeyRef = useRef('');

  const form = useZodForm(boardingZoneSchema, buildZoneInitialValues(zone));
  const resetForm = form.reset;

  useEffect(() => {
    if (!open) {
      syncedKeyRef.current = '';
      setServerError(null);
      return;
    }
    const key = zone
      ? `edit:${zone.id}:${zone.name}:${zone.code}:${zone.max_rooms}:${zone.is_active}`
      : 'create';
    if (syncedKeyRef.current !== key) {
      syncedKeyRef.current = key;
      setServerError(null);
      resetForm(buildZoneInitialValues(zone));
    }
  }, [open, zone, resetForm]);

  const saveMut = useMutation({
    mutationFn: async (vals: BoardingZoneFormValues) => {
      const parsedMax = vals.max_rooms.trim() ? Number(vals.max_rooms.trim()) : null;
      if (zone) {
        await apiRequest(`/boarding-zones/${zone.id}`, {
          method: 'PATCH',
          organizationId: orgId,
          branchId,
          body: {
            code: vals.code.trim() || undefined,
            name: vals.name.trim(),
            description: vals.description.trim() || null,
            max_rooms: parsedMax,
            is_active: vals.is_active,
          },
        });
        return;
      }
      await apiRequest('/boarding-zones', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          code: vals.code.trim() || undefined,
          name: vals.name.trim(),
          description: vals.description.trim() || undefined,
          max_rooms: parsedMax,
        },
      });
    },
    onSuccess: async () => {
      setServerError(null);
      toast.success(
        isEdit
          ? 'Zona penitipan berhasil diperbarui.'
          : 'Zona penitipan baru berhasil ditambahkan.',
      );
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['boarding-zones', orgId, branchId] }),
        qc.invalidateQueries({ queryKey: ['boarding-rooms', orgId, branchId] }),
      ]);
      syncedKeyRef.current = '';
      onClose();
    },
    onError: (err) => {
      setServerError(
        describeApiError(
          err,
          isEdit ? 'Gagal memperbarui zona penitipan.' : 'Gagal menambahkan zona penitipan.',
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

  const formId = 'boarding-zone-drawer-form';

  return (
    <Drawer
      open={open}
      onClose={handleClose}
      size="md"
      title={isEdit ? `Ubah Zona — ${zone?.name ?? ''}` : 'Tambah Zona / Ruang Penitipan'}
      description="Kelompokkan unit kamar penitipan ke dalam zona atau ruangan beserta kapasitas maksimalnya."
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
            {isEdit ? 'Simpan Perubahan' : 'Simpan Zona'}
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

        <Field label="Nama Zona / Ruang" error={form.errors.name} required>
          <Input
            value={form.values.name}
            hasError={Boolean(form.errors.name)}
            onChange={(e) => form.setValue('name', e.target.value)}
            placeholder="Contoh: Zona Kucing Lantai 1"
          />
        </Field>

        <Field
          label="Kode Zona (Opsional)"
          error={form.errors.code}
          hint="Kosongkan untuk membuat kode otomatis berformat ringkas (mis. ZN-KUC-001)."
        >
          <CodeInput
            mode="upper"
            value={form.values.code}
            hasError={Boolean(form.errors.code)}
            onValueChange={(v) => form.setValue('code', v)}
            placeholder="mis. ZN-KUC-001 (kosongkan untuk otomatis)"
          />
        </Field>

        <Field
          label="Kapasitas Maksimal Kamar (Opsional)"
          error={form.errors.max_rooms}
          hint={
            zone
              ? `Kosongkan bila tidak dibatasi. Saat ini zona ini memiliki ${zone.room_count} unit kamar.`
              : 'Kosongkan bila jumlah unit kamar di zona ini tidak dibatasi.'
          }
        >
          <Input
            type="number"
            min={1}
            max={500}
            step={1}
            value={form.values.max_rooms}
            hasError={Boolean(form.errors.max_rooms)}
            onChange={(e) => form.setValue('max_rooms', e.target.value)}
            placeholder="Contoh: 12"
          />
        </Field>

        <Field label="Deskripsi (Opsional)" error={form.errors.description}>
          <Textarea
            rows={3}
            value={form.values.description}
            hasError={Boolean(form.errors.description)}
            onChange={(e) => form.setValue('description', e.target.value)}
            placeholder="Contoh: Ruangan khusus kucing ber-AC dengan area bermain vertikal"
          />
        </Field>

        {isEdit && zone && (
          <div className="rounded-xl border border-line bg-paper/45 p-3.5">
            <CheckboxField
              name="zone_is_active"
              label="Zona aktif dan dapat menerima tamu baru"
              description={
                zone.occupied_room_count > 0
                  ? `Tidak dapat dinonaktifkan selama ${zone.occupied_room_count} kamar di zona ini masih terisi.`
                  : 'Zona nonaktif tidak akan muncul pada pilihan check-in.'
              }
              checked={Boolean(form.values.is_active)}
              disabled={zone.occupied_room_count > 0}
              onChange={(e) => form.setValue('is_active', e.target.checked)}
            />
          </div>
        )}
      </form>
    </Drawer>
  );
}
