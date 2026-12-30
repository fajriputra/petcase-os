'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, FlaskConical, Pencil } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { usePetCombobox } from '@/hooks/use-entity-comboboxes';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import {
  COMPOUNDING_RECORD_CREATE_INITIAL,
  COMPOUNDING_RECORD_EDIT_INITIAL,
  compoundingRecordCreateSchema,
  compoundingRecordEditSchema,
  type CompoundingRecordCreateValues,
  type CompoundingRecordEditValues,
} from './pharmacy.schemas';
import type {
  CompoundingFormulaItem,
  PharmacyCompoundingCreateDrawerProps,
  PharmacyCompoundingEditDrawerProps,
} from './pharmacy.types';

export function PharmacyCompoundingCreateDrawer({
  open,
  orgId,
  orgSlug,
  branchId,
  canCreateRecord,
  onClose,
  onCreated,
}: PharmacyCompoundingCreateDrawerProps) {
  const qc = useQueryClient();
  const [apiError, setApiError] = useState<string | null>(null);
  const form = useZodForm(compoundingRecordCreateSchema, COMPOUNDING_RECORD_CREATE_INITIAL);
  const petCombo = usePetCombobox(orgId, { enabled: open });

  useEffect(() => {
    if (!open) return;
    setApiError(null);
    form.reset(COMPOUNDING_RECORD_CREATE_INITIAL);
  }, [open]);

  const allFormulasQuery = useQuery({
    queryKey: ['pharmacy', orgId, 'compounding-formulas', 'lookup'],
    enabled: open && canCreateRecord,
    queryFn: async () =>
      extractList<CompoundingFormulaItem>(
        (
          await apiRequest<unknown>('/pharmacy/compounding/formulas?page=1&page_size=100', {
            organizationId: orgId,
            branchId,
          })
        ).data,
      ),
  });

  const createMutation = useMutation({
    mutationFn: (v: CompoundingRecordCreateValues) =>
      apiRequest('/pharmacy/compounding/records', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          formula_id: v.formula_id,
          pet_id: v.pet_id || undefined,
          prepared_quantity: v.prepared_quantity.trim(),
          unit_label: v.unit_label.trim(),
          notes: v.notes.trim() || undefined,
        },
      }),
    onSuccess: () => {
      toast.success('Batch obat racikan & Beyond-Use Date berhasil dicatat.');
      void qc.invalidateQueries({ queryKey: ['pharmacy', orgId, branchId, 'compounding-records'] });
      onCreated();
    },
    onError: (e) => {
      const msg = describeApiError(e, 'Gagal mencatat batch peracikan.');
      setApiError(msg);
      toast.error(msg);
    },
  });

  const formulaOptions = (allFormulasQuery.data ?? [])
    .filter((f) => f.is_active !== false)
    .map((f) => ({
      value: f.id,
      label: `${f.code} — ${f.name} (${f.dosage_form} · BUD ${f.beyond_use_days} hari)`,
    }));

  return (
    <Drawer
      open={open}
      onClose={() => {
        if (!createMutation.isPending) onClose();
      }}
      title="Catat Batch Peracikan & BUD"
      description="Pilih formula obat racikan untuk menerbitkan kode batch otomatis dan tanggal Beyond-Use Date (BUD)."
      size="lg"
      footer={
        <>
          <Button
            type="button"
            variant="ghost"
            disabled={createMutation.isPending}
            onClick={onClose}
          >
            Batal
          </Button>
          <Button
            type="submit"
            form="compounding-record-create-form"
            loading={createMutation.isPending}
            disabled={
              createMutation.isPending ||
              !branchId ||
              (!allFormulasQuery.isLoading && formulaOptions.length === 0)
            }
            iconLeft={<FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Catat Peracikan &amp; Terbitkan BUD
          </Button>
        </>
      }
    >
      <form
        id="compounding-record-create-form"
        noValidate
        onSubmit={form.handleSubmit((v) => {
          setApiError(null);
          createMutation.mutate(v);
        })}
        className="space-y-4"
      >
        {apiError && <Alert tone="danger">{apiError}</Alert>}

        {!allFormulasQuery.isLoading && formulaOptions.length === 0 && (
          <Alert tone="warn">
            <p className="font-semibold">Belum ada formula racikan aktif.</p>
            <p className="mt-1 text-xs leading-relaxed">
              Buat minimal satu formula obat racikan terlebih dahulu sebelum mencatat batch
              peracikan.
            </p>
            <div className="mt-2">
              <Link
                href={`/org/${orgSlug}/pharmacy/formulas`}
                className="inline-flex items-center gap-1 text-xs font-semibold text-forest-800 underline underline-offset-2 hover:text-forest-900"
              >
                Buka Formula Obat Racikan
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </Alert>
        )}

        <Field
          label="Pilih Formula Racikan"
          htmlFor="cmp-formula-id"
          required
          error={form.errors.formula_id}
        >
          <Select
            id="cmp-formula-id"
            value={form.values.formula_id}
            invalid={Boolean(form.errors.formula_id)}
            disabled={allFormulasQuery.isLoading || formulaOptions.length === 0}
            options={formulaOptions}
            placeholder={
              allFormulasQuery.isLoading
                ? 'Memuat daftar formula…'
                : formulaOptions.length === 0
                  ? 'Belum ada formula racikan'
                  : 'Pilih formula racikan…'
            }
            onChange={(e) => form.setValue('formula_id', e.target.value)}
          />
        </Field>

        <Field
          label="Pasien Hewan (Opsional)"
          htmlFor="cmp-pet-id"
          hint="Kosongkan bila racikan dibuat sebagai stok batch umum."
        >
          <Select
            id="cmp-pet-id"
            value={form.values.pet_id}
            {...petCombo.selectProps}
            placeholder="Pilih pasien bila khusus 1 pasien…"
            onChange={(e) => form.setValue('pet_id', e.target.value)}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Jumlah Dibuat"
            htmlFor="cmp-prepared-qty"
            required
            error={form.errors.prepared_quantity}
          >
            <Input
              id="cmp-prepared-qty"
              type="number"
              min="0.1"
              step="any"
              value={form.values.prepared_quantity}
              invalid={Boolean(form.errors.prepared_quantity)}
              onChange={(e) => form.setValue('prepared_quantity', e.target.value)}
              onBlur={() => form.blur('prepared_quantity')}
              placeholder="Mis. 10"
            />
          </Field>
          <Field label="Satuan" htmlFor="cmp-unit-label" required error={form.errors.unit_label}>
            <Input
              id="cmp-unit-label"
              value={form.values.unit_label}
              invalid={Boolean(form.errors.unit_label)}
              onChange={(e) => form.setValue('unit_label', e.target.value)}
              onBlur={() => form.blur('unit_label')}
              placeholder="Mis. kapsul / botol / pot"
            />
          </Field>
        </div>

        <Field label="Catatan (Opsional)" htmlFor="cmp-notes" error={form.errors.notes}>
          <Textarea
            id="cmp-notes"
            rows={3}
            value={form.values.notes}
            invalid={Boolean(form.errors.notes)}
            onChange={(e) => form.setValue('notes', e.target.value)}
            placeholder="Catatan tambahan hasil peracikan, warna, atau instruksi penyimpanan…"
          />
        </Field>
      </form>
    </Drawer>
  );
}

export function PharmacyCompoundingEditDrawer({
  record,
  orgId,
  branchId,
  onClose,
  onUpdated,
}: PharmacyCompoundingEditDrawerProps) {
  const qc = useQueryClient();
  const [apiError, setApiError] = useState<string | null>(null);
  const form = useZodForm(compoundingRecordEditSchema, COMPOUNDING_RECORD_EDIT_INITIAL);

  useEffect(() => {
    if (!record) return;
    setApiError(null);
    form.reset({
      prepared_quantity: String(Number(record.prepared_quantity)),
      unit_label: record.unit_label,
      beyond_use_date: record.beyond_use_date.slice(0, 10),
      notes: record.notes ?? '',
    });
  }, [record]);

  const updateMutation = useMutation({
    mutationFn: (v: CompoundingRecordEditValues) => {
      if (!record) throw new Error('Batch peracikan tidak dipilih.');
      return apiRequest(`/pharmacy/compounding/records/${record.id}`, {
        method: 'PATCH',
        organizationId: orgId,
        branchId,
        body: {
          prepared_quantity: v.prepared_quantity.trim(),
          unit_label: v.unit_label.trim(),
          beyond_use_date: v.beyond_use_date.trim(),
          notes: v.notes.trim() || null,
        },
      });
    },
    onSuccess: () => {
      toast.success('Perubahan batch peracikan berhasil disimpan.');
      void qc.invalidateQueries({ queryKey: ['pharmacy', orgId, branchId, 'compounding-records'] });
      onUpdated();
    },
    onError: (e) => {
      const msg = describeApiError(e, 'Gagal menyimpan perubahan batch peracikan.');
      setApiError(msg);
      toast.error(msg);
    },
  });

  return (
    <Drawer
      open={Boolean(record)}
      onClose={() => {
        if (!updateMutation.isPending) onClose();
      }}
      title="Ubah Batch Peracikan & BUD"
      description={
        record
          ? `Perbarui jumlah, satuan, tanggal Beyond-Use Date, atau catatan untuk batch ${record.batch_code}.`
          : undefined
      }
      size="lg"
      footer={
        <>
          <Button
            type="button"
            variant="ghost"
            disabled={updateMutation.isPending}
            onClick={onClose}
          >
            Batal
          </Button>
          <Button
            type="submit"
            form="compounding-record-edit-form"
            loading={updateMutation.isPending}
            disabled={updateMutation.isPending || !branchId}
            iconLeft={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Simpan Perubahan
          </Button>
        </>
      }
    >
      <form
        id="compounding-record-edit-form"
        noValidate
        onSubmit={form.handleSubmit((v) => {
          setApiError(null);
          updateMutation.mutate(v);
        })}
        className="space-y-4"
      >
        {apiError && <Alert tone="danger">{apiError}</Alert>}

        {record && (
          <div className="rounded-xl border border-line bg-paper/50 p-3.5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono font-semibold text-ink">{record.batch_code}</span>
              {record.formula_code && <Badge tone="neutral">{record.formula_code}</Badge>}
            </div>
            <p className="mt-1 text-ink-soft">
              Formula: <strong className="text-ink">{record.formula_name ?? 'Obat Racikan'}</strong>
              {record.pet_name ? ` · Pasien: ${record.pet_name}` : ''}
            </p>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Jumlah Dibuat"
            htmlFor="cmp-edit-qty"
            required
            error={form.errors.prepared_quantity}
          >
            <Input
              id="cmp-edit-qty"
              type="number"
              min="0.1"
              step="any"
              value={form.values.prepared_quantity}
              invalid={Boolean(form.errors.prepared_quantity)}
              onChange={(e) => form.setValue('prepared_quantity', e.target.value)}
              onBlur={() => form.blur('prepared_quantity')}
            />
          </Field>

          <Field
            label="Satuan"
            htmlFor="cmp-edit-unit"
            required
            error={form.errors.unit_label}
          >
            <Input
              id="cmp-edit-unit"
              value={form.values.unit_label}
              invalid={Boolean(form.errors.unit_label)}
              onChange={(e) => form.setValue('unit_label', e.target.value)}
              onBlur={() => form.blur('unit_label')}
            />
          </Field>
        </div>

        <Field
          label="Tanggal Beyond-Use Date (BUD)"
          htmlFor="cmp-edit-bud"
          required
          error={form.errors.beyond_use_date}
        >
          <Input
            id="cmp-edit-bud"
            type="date"
            value={form.values.beyond_use_date}
            invalid={Boolean(form.errors.beyond_use_date)}
            onChange={(e) => form.setValue('beyond_use_date', e.target.value)}
            onBlur={() => form.blur('beyond_use_date')}
          />
        </Field>

        <Field label="Catatan (Opsional)" htmlFor="cmp-edit-notes" error={form.errors.notes}>
          <Textarea
            id="cmp-edit-notes"
            rows={3}
            value={form.values.notes}
            invalid={Boolean(form.errors.notes)}
            onChange={(e) => form.setValue('notes', e.target.value)}
            placeholder="Catatan tambahan hasil peracikan, warna, atau instruksi penyimpanan…"
          />
        </Field>
      </form>
    </Drawer>
  );
}
