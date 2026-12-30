'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { CodeInput, DecimalUnitInput, Field, Input, Textarea } from '@/components/ui/field';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import {
  FORMULA_INITIAL,
  formatIngredientsList,
  formulaFormSchema,
  type FormulaFormValues,
} from './pharmacy.schemas';
import type { PharmacyFormulaDrawerProps } from './pharmacy.types';

export function PharmacyFormulaDrawer({
  open,
  editingFormula,
  orgId,
  branchId,
  onClose,
  onSaved,
}: PharmacyFormulaDrawerProps) {
  const qc = useQueryClient();
  const [apiError, setApiError] = useState<string | null>(null);
  const [editCodeError, setEditCodeError] = useState<string | null>(null);
  const form = useZodForm(formulaFormSchema, FORMULA_INITIAL);

  useEffect(() => {
    if (!open) return;
    setApiError(null);
    setEditCodeError(null);

    if (editingFormula) {
      form.reset({
        code: editingFormula.code,
        name: editingFormula.name,
        dosage_form: editingFormula.dosage_form,
        strength_label: editingFormula.strength_label,
        ingredients: formatIngredientsList(editingFormula.ingredients_json) || '-',
        beyond_use_days: String(editingFormula.beyond_use_days),
        instructions: editingFormula.instructions ?? '',
      });
    } else {
      form.reset(FORMULA_INITIAL);
    }
  }, [open, editingFormula]);

  const saveMut = useMutation({
    mutationFn: async (v: FormulaFormValues) => {
      const ingredientsJson = v.ingredients
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((name) => ({ name }));

      const trimmedCode = v.code.trim().toUpperCase();

      if (editingFormula) {
        return apiRequest(`/pharmacy/compounding/formulas/${editingFormula.id}`, {
          method: 'PATCH',
          organizationId: orgId,
          branchId,
          body: {
            code: trimmedCode,
            name: v.name.trim(),
            dosage_form: v.dosage_form.trim(),
            strength_label: v.strength_label.trim(),
            ingredients_json: ingredientsJson,
            beyond_use_days: Number(v.beyond_use_days),
            instructions: v.instructions.trim() || null,
          },
        });
      }

      return apiRequest('/pharmacy/compounding/formulas', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          code: trimmedCode || undefined,
          name: v.name.trim(),
          dosage_form: v.dosage_form.trim(),
          strength_label: v.strength_label.trim(),
          ingredients_json: ingredientsJson,
          beyond_use_days: Number(v.beyond_use_days),
          instructions: v.instructions.trim() || undefined,
        },
      });
    },
    onSuccess: () => {
      toast.success(
        editingFormula
          ? 'Perubahan formula racikan berhasil disimpan.'
          : 'Formula obat racikan berhasil ditambahkan.',
      );
      void qc.invalidateQueries({ queryKey: ['pharmacy', orgId, 'compounding-formulas'] });
      onSaved(Boolean(editingFormula));
    },
    onError: (e) => {
      const msg = describeApiError(e, 'Gagal menyimpan formula racikan.');
      setApiError(msg);
      toast.error(msg);
    },
  });

  const codeError = editCodeError ?? form.errors.code;

  return (
    <Drawer
      open={open}
      onClose={() => {
        if (!saveMut.isPending) onClose();
      }}
      title={editingFormula ? 'Ubah Formula Obat Racikan' : 'Tambah Formula Obat Racikan'}
      description={
        editingFormula
          ? `Perbarui detail formula ${editingFormula.code} (${editingFormula.name}).`
          : 'Tetapkan standar komposisi bahan, bentuk sediaan, masa BUD, dan instruksi peracikan.'
      }
      size="lg"
      footer={
        <>
          <Button type="button" variant="ghost" disabled={saveMut.isPending} onClick={onClose}>
            Batal
          </Button>
          <Button
            type="submit"
            form="compounding-formula-drawer-form"
            loading={saveMut.isPending}
            disabled={saveMut.isPending}
            iconLeft={
              editingFormula ? (
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              )
            }
          >
            {editingFormula ? 'Simpan Perubahan' : 'Simpan Formula'}
          </Button>
        </>
      }
    >
      <form
        id="compounding-formula-drawer-form"
        noValidate
        onSubmit={form.handleSubmit((v) => {
          setApiError(null);
          if (editingFormula && v.code.trim().length < 2) {
            setEditCodeError('Kode formula wajib diisi minimal 2 karakter.');
            return;
          }
          setEditCodeError(null);
          saveMut.mutate(v);
        })}
        className="space-y-4"
      >
        {apiError && <Alert tone="danger">{apiError}</Alert>}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label={editingFormula ? 'Kode Formula' : 'Kode Formula (Opsional)'}
            htmlFor="formula-code"
            required={Boolean(editingFormula)}
            error={codeError}
            hint={
              editingFormula
                ? 'Kode unik formula racikan dalam organisasi ini.'
                : 'Kosongkan agar dibuat otomatis dari nama racikan (mis. CMP-FLUKUC-01).'
            }
          >
            <CodeInput
              id="formula-code"
              mode="upper"
              value={form.values.code}
              invalid={Boolean(codeError)}
              onValueChange={(v) => {
                form.setValue('code', v);
                if (editCodeError) setEditCodeError(null);
              }}
              onBlur={() => form.blur('code')}
              placeholder={editingFormula ? 'Mis. CMP-FLUKUC-01' : 'Kosongkan untuk otomatis…'}
            />
          </Field>
          <Field label="Nama Racikan" htmlFor="formula-name" required error={form.errors.name}>
            <Input
              id="formula-name"
              value={form.values.name}
              invalid={Boolean(form.errors.name)}
              onChange={(e) => form.setValue('name', e.target.value)}
              onBlur={() => form.blur('name')}
              placeholder="Mis. Racikan Flu Kucing"
            />
          </Field>
          <Field
            label="Bentuk Sediaan"
            htmlFor="formula-dosage-form"
            required
            error={form.errors.dosage_form}
          >
            <Input
              id="formula-dosage-form"
              value={form.values.dosage_form}
              invalid={Boolean(form.errors.dosage_form)}
              onChange={(e) => form.setValue('dosage_form', e.target.value)}
              onBlur={() => form.blur('dosage_form')}
              placeholder="Kapsul / Sirup / Salep"
            />
          </Field>
          <Field
            label="Kekuatan Dosis"
            htmlFor="formula-strength"
            required
            error={form.errors.strength_label}
          >
            <Input
              id="formula-strength"
              value={form.values.strength_label}
              invalid={Boolean(form.errors.strength_label)}
              onChange={(e) => form.setValue('strength_label', e.target.value)}
              onBlur={() => form.blur('strength_label')}
              placeholder="Mis. 25 mg / kapsul"
            />
          </Field>
          <Field
            label="Masa Beyond-Use Date (Hari)"
            htmlFor="formula-bud-days"
            required
            error={form.errors.beyond_use_days}
            hint="Default 14 hari sejak tanggal peracikan."
          >
            <DecimalUnitInput
              id="formula-bud-days"
              unit="hari"
              maxDecimals={0}
              value={form.values.beyond_use_days}
              invalid={Boolean(form.errors.beyond_use_days)}
              onValueChange={(v) => form.setValue('beyond_use_days', v)}
              onBlur={() => form.blur('beyond_use_days')}
            />
          </Field>
          <Field
            label="Komposisi Bahan (pisahkan koma)"
            htmlFor="formula-ingredients"
            required
            error={form.errors.ingredients}
          >
            <Input
              id="formula-ingredients"
              value={form.values.ingredients}
              invalid={Boolean(form.errors.ingredients)}
              onChange={(e) => form.setValue('ingredients', e.target.value)}
              onBlur={() => form.blur('ingredients')}
              placeholder="Mis. Doxycycline 25mg, CTM 1mg, Vitamin C"
            />
          </Field>
        </div>

        <Field
          label="Instruksi Peracikan & Penyimpanan (Opsional)"
          htmlFor="formula-instructions"
          error={form.errors.instructions}
        >
          <Textarea
            id="formula-instructions"
            rows={3}
            value={form.values.instructions}
            invalid={Boolean(form.errors.instructions)}
            onChange={(e) => form.setValue('instructions', e.target.value)}
            placeholder="Mis. Gerus halus, masukkan kapsul ukuran 4, simpan di wadah kedap cahaya."
          />
        </Field>
      </form>
    </Drawer>
  );
}
