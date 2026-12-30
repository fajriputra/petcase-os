'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { BedDouble } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { CheckboxField } from '@/components/ui/checkbox-field';
import { Drawer } from '@/components/ui/drawer';
import { Alert } from '@/components/ui/feedback';
import { CurrencyInput, Field, Input, Select, Textarea } from '@/components/ui/field';
import type { SelectOption } from '@/components/ui/select.types';
import { useCustomerCombobox, usePetCombobox } from '@/hooks/use-entity-comboboxes';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { toDateTimeLocalValue } from './grooming.utils';
import {
  createBoardingReservationSchema,
  type BoardingReservationFormValues,
} from './pet-services.schemas';
import type { BoardingReservationItem } from './pet-services.types';

function buildInitialReservationValues(
  reservation?: BoardingReservationItem | null,
): BoardingReservationFormValues {
  if (!reservation) {
    return {
      customer_id: '',
      pet_id: '',
      planned_check_in: '',
      planned_check_out: '',
      feeding_instructions: '',
      medication_instructions: '',
      special_notes: '',
      require_deposit: false,
      deposit_amount: '',
    };
  }
  return {
    customer_id: reservation.customer_id,
    pet_id: reservation.pet_id,
    planned_check_in: toDateTimeLocalValue(reservation.planned_check_in),
    planned_check_out: toDateTimeLocalValue(reservation.planned_check_out),
    feeding_instructions: reservation.feeding_instructions ?? '',
    medication_instructions: reservation.medication_instructions ?? '',
    special_notes: reservation.special_notes ?? '',
    require_deposit: false,
    deposit_amount: '',
  };
}

export function BoardingReservationDrawer({
  open,
  reservation,
  availableRoomsCount,
  totalRoomsCount,
  orgId,
  branchId,
  onClose,
}: {
  open: boolean;
  reservation: BoardingReservationItem | null;
  availableRoomsCount: number;
  totalRoomsCount: number;
  orgId: string;
  branchId: string | undefined;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const isEdit = Boolean(reservation);
  const [serverError, setServerError] = useState<string | null>(null);
  const syncedKeyRef = useRef('');

  const form = useZodForm(
    createBoardingReservationSchema,
    buildInitialReservationValues(reservation),
  );
  const resetForm = form.reset;

  useEffect(() => {
    if (!open) {
      syncedKeyRef.current = '';
      setServerError(null);
      return;
    }
    const key = reservation ? `edit:${reservation.id}:${reservation.version}` : 'create';
    if (syncedKeyRef.current !== key) {
      syncedKeyRef.current = key;
      setServerError(null);
      resetForm(buildInitialReservationValues(reservation));
    }
  }, [open, reservation, resetForm]);

  const customerCombo = useCustomerCombobox(orgId, {
    activeOnly: true,
    hasPetsOnly: true,
    enabled: open,
  });

  const petCombo = usePetCombobox(orgId, {
    customerId: form.values.customer_id || undefined,
    enabled: open && Boolean(form.values.customer_id),
  });

  const customerOptions = useMemo<SelectOption[]>(() => {
    const base = customerCombo.selectProps.options;
    if (
      reservation?.customer_id &&
      !base.some((o) => o.value === reservation.customer_id)
    ) {
      return [
        {
          value: reservation.customer_id,
          label: reservation.customer_name ?? 'Pelanggan terpilih',
        },
        ...base,
      ];
    }
    return base;
  }, [customerCombo.selectProps.options, reservation]);

  const petOptions = useMemo<SelectOption[]>(() => {
    const base = petCombo.selectProps.options;
    if (
      reservation?.pet_id &&
      form.values.customer_id === reservation.customer_id &&
      !base.some((o) => o.value === reservation.pet_id)
    ) {
      return [
        {
          value: reservation.pet_id,
          label: reservation.pet_name ?? 'Hewan terpilih',
        },
        ...base,
      ];
    }
    return base;
  }, [petCombo.selectProps.options, reservation, form.values.customer_id]);

  const saveMut = useMutation({
    mutationFn: async (vals: BoardingReservationFormValues) => {
      if (reservation) {
        await apiRequest(`/boarding-reservations/${reservation.id}`, {
          method: 'PATCH',
          organizationId: orgId,
          branchId,
          body: {
            version: reservation.version,
            customer_id: vals.customer_id,
            pet_id: vals.pet_id,
            planned_check_in: new Date(vals.planned_check_in).toISOString(),
            planned_check_out: new Date(vals.planned_check_out).toISOString(),
            feeding_instructions: vals.feeding_instructions?.trim() || null,
            medication_instructions: vals.medication_instructions?.trim() || null,
            special_notes: vals.special_notes?.trim() || null,
          },
        });
        return;
      }

      await apiRequest('/boarding-reservations', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          customer_id: vals.customer_id,
          pet_id: vals.pet_id,
          planned_check_in: new Date(vals.planned_check_in).toISOString(),
          planned_check_out: new Date(vals.planned_check_out).toISOString(),
          feeding_instructions: vals.feeding_instructions?.trim() || undefined,
          medication_instructions: vals.medication_instructions?.trim() || undefined,
          special_notes: vals.special_notes?.trim() || undefined,
          require_deposit: Boolean(vals.require_deposit),
          deposit_amount:
            vals.require_deposit && vals.deposit_amount ? vals.deposit_amount : undefined,
        },
      });
    },
    onSuccess: async () => {
      setServerError(null);
      toast.success(
        isEdit
          ? 'Reservasi penitipan berhasil diperbarui.'
          : 'Reservasi penitipan baru berhasil dibuat.',
      );
      await qc.invalidateQueries({ queryKey: ['boarding-reservations', orgId, branchId] });
      syncedKeyRef.current = '';
      onClose();
    },
    onError: (err) => {
      setServerError(
        describeApiError(
          err,
          isEdit
            ? 'Gagal memperbarui reservasi penitipan.'
            : 'Gagal membuat reservasi penitipan.',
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

  function handleCustomerChange(nextCustomerId: string) {
    form.setValue('customer_id', nextCustomerId);
    form.setValue('pet_id', '');
  }

  const formId = 'boarding-reservation-drawer-form';

  return (
    <Drawer
      open={open}
      onClose={handleClose}
      size="lg"
      title={
        isEdit
          ? `Ubah Reservasi — ${reservation?.pet_name ?? 'Anabul'}`
          : 'Reservasi Penitipan Baru'
      }
      description="Catat rencana menginap, instruksi makan & obat, catatan khusus, serta ketentuan uang muka (DP)."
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
            {isEdit ? 'Simpan Perubahan' : 'Simpan Reservasi'}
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
        <div
          className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs ${
            availableRoomsCount > 0
              ? 'border-forest-200 bg-forest-50/60 text-forest-900'
              : 'border-ochre-300 bg-ochre-50/75 text-ink'
          }`}
        >
          <BedDouble className="h-4 w-4 shrink-0 text-forest-700" aria-hidden="true" />
          <span>
            {totalRoomsCount === 0 ? (
              'Belum ada unit kamar penitipan terdaftar di cabang ini.'
            ) : (
              <>
                <strong>{availableRoomsCount}</strong> dari <strong>{totalRoomsCount}</strong> kamar
                penitipan aktif tersedia di cabang ini.
              </>
            )}
          </span>
        </div>

        {serverError && <Alert tone="danger">{serverError}</Alert>}

        <Field
          label="Pelanggan"
          error={form.errors.customer_id}
          hint="Hanya menampilkan pelanggan aktif yang sudah memiliki pasien hewan."
          required
        >
          <Select
            value={form.values.customer_id}
            hasError={Boolean(form.errors.customer_id)}
            placeholder="Pilih pelanggan…"
            {...customerCombo.selectProps}
            options={customerOptions}
            onChange={(e) => handleCustomerChange(e.target.value)}
          />
        </Field>

        <Field
          label="Pasien Hewan"
          error={form.errors.pet_id}
          hint={
            form.values.customer_id
              ? 'Menampilkan hewan milik pelanggan yang dipilih.'
              : 'Pilih pelanggan terlebih dahulu untuk memilih hewan.'
          }
          required
        >
          <Select
            value={form.values.pet_id}
            disabled={!form.values.customer_id}
            hasError={Boolean(form.errors.pet_id)}
            placeholder={
              form.values.customer_id
                ? 'Pilih hewan milik pelanggan ini…'
                : 'Pilih pelanggan terlebih dahulu…'
            }
            {...petCombo.selectProps}
            options={petOptions}
            onChange={(e) => form.setValue('pet_id', e.target.value)}
          />
        </Field>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Rencana Check-In" error={form.errors.planned_check_in} required>
            <Input
              type="datetime-local"
              value={form.values.planned_check_in}
              hasError={Boolean(form.errors.planned_check_in)}
              onChange={(e) => form.setValue('planned_check_in', e.target.value)}
            />
          </Field>
          <Field label="Rencana Check-Out" error={form.errors.planned_check_out} required>
            <Input
              type="datetime-local"
              value={form.values.planned_check_out}
              hasError={Boolean(form.errors.planned_check_out)}
              onChange={(e) => form.setValue('planned_check_out', e.target.value)}
            />
          </Field>
        </div>

        <Field label="Instruksi Makan" error={form.errors.feeding_instructions}>
          <Textarea
            rows={2}
            value={form.values.feeding_instructions ?? ''}
            hasError={Boolean(form.errors.feeding_instructions)}
            onChange={(e) => form.setValue('feeding_instructions', e.target.value)}
            placeholder="Contoh: Pakan kering 2 kali sehari pagi dan sore, air matang"
          />
        </Field>

        <Field label="Instruksi Obat / Vitamin" error={form.errors.medication_instructions}>
          <Textarea
            rows={2}
            value={form.values.medication_instructions ?? ''}
            hasError={Boolean(form.errors.medication_instructions)}
            onChange={(e) => form.setValue('medication_instructions', e.target.value)}
            placeholder="Contoh: Vitamin bulu 1 kapsul pagi setelah makan"
          />
        </Field>

        <Field label="Catatan Khusus" error={form.errors.special_notes}>
          <Textarea
            rows={2}
            value={form.values.special_notes ?? ''}
            hasError={Boolean(form.errors.special_notes)}
            onChange={(e) => form.setValue('special_notes', e.target.value)}
            placeholder="Contoh: Sensitif terhadap suara keras, bawa selimut pribadi"
          />
        </Field>

        {!isEdit && (
          <div className="space-y-3 rounded-xl border border-line bg-paper/45 p-4">
            <CheckboxField
              name="require_deposit"
              label="Wajib DP (Uang Muka) sebelum Check-In Pet Hotel"
              checked={Boolean(form.values.require_deposit)}
              onChange={(e) => form.setValue('require_deposit', e.target.checked)}
            />
            {form.values.require_deposit && (
              <Field label="Nominal DP Wajib (Rp)" error={form.errors.deposit_amount} required>
                <CurrencyInput
                  placeholder="Contoh: 100000"
                  value={form.values.deposit_amount ?? ''}
                  hasError={Boolean(form.errors.deposit_amount)}
                  onValueChange={(v) => form.setValue('deposit_amount', v)}
                />
              </Field>
            )}
          </div>
        )}
      </form>
    </Drawer>
  );
}
