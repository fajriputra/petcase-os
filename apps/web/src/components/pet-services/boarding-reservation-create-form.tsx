'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BedDouble } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { CheckboxField } from '@/components/ui/checkbox-field';
import { Alert } from '@/components/ui/feedback';
import { CurrencyInput, Field, Input, Select, Textarea } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { useCustomerCombobox, usePetCombobox } from '@/hooks/use-entity-comboboxes';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { createBoardingReservationSchema } from './pet-services.schemas';
import type { BoardingRoomItem } from './pet-services.types';

export function BoardingReservationCreateForm({
  orgId,
  orgSlug,
  branchId,
  embedded = false,
  formId,
  hideFooter = false,
  onSubmittingChange,
  onSuccess,
  onCancel,
}: {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  embedded?: boolean;
  formId?: string;
  hideFooter?: boolean;
  onSubmittingChange?: (submitting: boolean) => void;
  onSuccess?: () => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const qc = useQueryClient();
  const backHref = `/org/${orgSlug}/pet-services/reservations`;
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const form = useZodForm(createBoardingReservationSchema, {
    customer_id: '',
    pet_id: '',
    planned_check_in: '',
    planned_check_out: '',
    feeding_instructions: '',
    medication_instructions: '',
    special_notes: '',
    require_deposit: false,
    deposit_amount: '',
  });

  const customerCombo = useCustomerCombobox(orgId, {
    activeOnly: true,
    hasPetsOnly: true,
  });

  const petCombo = usePetCombobox(orgId, {
    customerId: form.values.customer_id || undefined,
    enabled: Boolean(form.values.customer_id),
  });

  const roomsQuery = useQuery({
    queryKey: ['boarding-rooms', orgId, branchId],
    enabled: Boolean(branchId),
    queryFn: async () =>
      (await apiRequest<BoardingRoomItem[]>('/boarding-rooms', { organizationId: orgId, branchId }))
        .data,
  });

  const roomStats = useMemo(() => {
    const active = (roomsQuery.data ?? []).filter((r) => r.is_active);
    const available = active.filter((r) => !r.is_occupied);
    return { total: active.length, available: available.length };
  }, [roomsQuery.data]);

  const createMut = useMutation({
    mutationFn: async (vals: typeof form.values) => {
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
      setErrorMsg(null);
      toast.success('Reservasi penitipan berhasil dibuat.');
      await qc.invalidateQueries({ queryKey: ['boarding-reservations', orgId, branchId] });
      if (onSuccess) {
        onSuccess();
      } else {
        router.push(backHref);
      }
    },
    onError: (e: Error) => setErrorMsg(describeApiError(e, 'Gagal menyimpan reservasi penitipan.')),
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
      <div
        className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs ${
          roomStats.available > 0
            ? 'border-forest-200 bg-forest-50/60 text-forest-900'
            : 'border-ochre-300 bg-ochre-50/75 text-ink'
        }`}
      >
        <BedDouble className="h-4 w-4 shrink-0 text-forest-700" aria-hidden="true" />
        <span>
          <strong>{roomStats.available}</strong> dari <strong>{roomStats.total}</strong> kamar
          penitipan aktif tersedia di cabang ini.
        </span>
      </div>

      {errorMsg && <Alert tone="danger">{errorMsg}</Alert>}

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
          onChange={(e) => {
            form.setValue('customer_id', e.target.value);
            form.setValue('pet_id', '');
          }}
        />
      </Field>

      <Field
        label="Pasien hewan"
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
          onChange={(e) => form.setValue('pet_id', e.target.value)}
        />
      </Field>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Rencana check-in" error={form.errors.planned_check_in} required>
          <Input
            type="datetime-local"
            value={form.values.planned_check_in}
            hasError={Boolean(form.errors.planned_check_in)}
            onChange={(e) => form.setValue('planned_check_in', e.target.value)}
          />
        </Field>
        <Field label="Rencana check-out" error={form.errors.planned_check_out} required>
          <Input
            type="datetime-local"
            value={form.values.planned_check_out}
            hasError={Boolean(form.errors.planned_check_out)}
            onChange={(e) => form.setValue('planned_check_out', e.target.value)}
          />
        </Field>
      </div>

      <Field label="Instruksi makan">
        <Textarea
          rows={2}
          value={form.values.feeding_instructions ?? ''}
          onChange={(e) => form.setValue('feeding_instructions', e.target.value)}
          placeholder="Contoh: Pakan kering 2 kali sehari pagi dan sore"
        />
      </Field>

      <Field label="Instruksi obat / vitamin">
        <Textarea
          rows={2}
          value={form.values.medication_instructions ?? ''}
          onChange={(e) => form.setValue('medication_instructions', e.target.value)}
          placeholder="Contoh: Vitamin bulu 1 kapsul pagi setelah makan"
        />
      </Field>

      <Field label="Catatan khusus">
        <Textarea
          rows={2}
          value={form.values.special_notes ?? ''}
          onChange={(e) => form.setValue('special_notes', e.target.value)}
          placeholder="Contoh: Alergi ayam, bawa selimut pribadi"
        />
      </Field>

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

      {!hideFooter && (
        <FormPageActions
          cancelHref={backHref}
          onCancel={onCancel}
          submitLabel="Simpan reservasi"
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
      backLabel="Kembali ke reservasi penitipan"
      title="Buat reservasi penitipan"
      description="Catat rencana menginap dan instruksi perawatan hewan."
    >
      {formBody}
    </FormPageLayout>
  );
}
