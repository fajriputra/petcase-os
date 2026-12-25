'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FlaskConical, Plus } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Field, Input, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { toast } from '@/stores/toast.store';
import type {
  CompoundingFormulaItem,
  CompoundingRecordItem,
  PharmacyCompoundingPanelProps,
} from './pharmacy.types';

export function PharmacyCompoundingPanel({
  orgId,
  branchId,
  canManage,
}: PharmacyCompoundingPanelProps) {
  const qc = useQueryClient();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [dosageForm, setDosageForm] = useState('Kapsul');
  const [strength, setStrength] = useState('');
  const [ingredients, setIngredients] = useState('');
  const [recordFormulaId, setRecordFormulaId] = useState('');
  const [recordQty, setRecordQty] = useState('10');
  const [recordUnit, setRecordUnit] = useState('kapsul');

  const recordsPagination = useServerPagination(10);

  const formulasQuery = useQuery({
    queryKey: ['pharmacy', orgId, 'compounding-formulas'],
    queryFn: async () =>
      extractList<CompoundingFormulaItem>(
        (
          await apiRequest<unknown>('/pharmacy/compounding/formulas', {
            organizationId: orgId,
            branchId,
          })
        ).data,
      ),
  });

  const recordsQuery = useQuery({
    queryKey: [
      'pharmacy',
      orgId,
      branchId,
      'compounding-records',
      recordsPagination.page,
      recordsPagination.pageSize,
    ],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(recordsPagination.page),
        page_size: String(recordsPagination.pageSize),
      });
      const res = await apiRequest<{ items: CompoundingRecordItem[] }>(
        `/pharmacy/compounding/records?${qs.toString()}`,
        {
          organizationId: orgId,
          branchId,
        },
      );
      return { items: extractList<CompoundingRecordItem>(res.data), meta: res.meta };
    },
  });

  const recordItems = recordsQuery.data?.items ?? [];
  const recordMeta = recordsPagination.resolveMeta(recordsQuery.data?.meta, recordItems.length);

  const createFormulaMutation = useMutation({
    mutationFn: () =>
      apiRequest('/pharmacy/compounding/formulas', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          code: code.trim(),
          name: name.trim(),
          dosage_form: dosageForm.trim(),
          strength_label: strength.trim() || 'Standar',
          ingredients_json: ingredients
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
            .map((item) => ({ name: item })),
          beyond_use_days: 14,
        },
      }),
    onSuccess: () => {
      toast.success('Formula obat racikan berhasil disimpan.');
      setCode('');
      setName('');
      setStrength('');
      setIngredients('');
      void qc.invalidateQueries({ queryKey: ['pharmacy', orgId, 'compounding-formulas'] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal menyimpan formula racikan.')),
  });

  const createRecordMutation = useMutation({
    mutationFn: () =>
      apiRequest('/pharmacy/compounding/records', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          formula_id: recordFormulaId,
          prepared_quantity: recordQty,
          unit_label: recordUnit.trim() || 'kapsul',
        },
      }),
    onSuccess: () => {
      toast.success('Batch obat racikan & Beyond-Use Date berhasil dicatat.');
      void qc.invalidateQueries({ queryKey: ['pharmacy', orgId, branchId, 'compounding-records'] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal mencatat peracikan.')),
  });

  const formulaOptions = (formulasQuery.data ?? []).map((f) => ({
    value: f.id,
    label: `${f.code} — ${f.name} (${f.dosage_form})`,
  }));

  return (
    <Panel
      title="Obat Racikan (Compounding Farmasi)"
      description="Kelola formula racikan veteriner, catatan batch peracikan, dan Beyond-Use Date (BUD)."
    >
      {canManage && (
        <div className="mb-5 grid gap-5 lg:grid-cols-2">
          <div className="space-y-3 rounded-xl border border-line bg-paper/35 p-4">
            <p className="text-xs font-semibold uppercase text-ink-mute">Tambah Formula Racikan</p>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <Field label="Kode Formula" htmlFor="cmp-code">
                <Input
                  id="cmp-code"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="Mis. CMP-FLU-CAT"
                />
              </Field>
              <Field label="Nama Racikan" htmlFor="cmp-name">
                <Input
                  id="cmp-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Mis. Racikan Flu Kucing"
                />
              </Field>
              <Field label="Bentuk Sediaan" htmlFor="cmp-form">
                <Input
                  id="cmp-form"
                  value={dosageForm}
                  onChange={(e) => setDosageForm(e.target.value)}
                  placeholder="Kapsul / Sirup / Salep"
                />
              </Field>
              <Field label="Kekuatan Dosis" htmlFor="cmp-str">
                <Input
                  id="cmp-str"
                  value={strength}
                  onChange={(e) => setStrength(e.target.value)}
                  placeholder="Mis. 25 mg / kapsul"
                />
              </Field>
            </div>
            <Field label="Komposisi Bahan (pisahkan koma)" htmlFor="cmp-ing">
              <Input
                id="cmp-ing"
                value={ingredients}
                onChange={(e) => setIngredients(e.target.value)}
                placeholder="Mis. Doxycycline 25mg, CTM 1mg, Vitamin C"
              />
            </Field>
            <Button
              type="button"
              size="sm"
              loading={createFormulaMutation.isPending}
              disabled={!code.trim() || !name.trim()}
              iconLeft={<Plus className="h-3.5 w-3.5" />}
              onClick={() => createFormulaMutation.mutate()}
            >
              Simpan Formula
            </Button>
          </div>

          <div className="space-y-3 rounded-xl border border-line bg-paper/35 p-4">
            <p className="text-xs font-semibold uppercase text-ink-mute">Catat Batch Peracikan</p>
            <Field label="Pilih Formula" htmlFor="rec-formula">
              <Select
                id="rec-formula"
                value={recordFormulaId}
                options={formulaOptions}
                placeholder="Pilih formula racikan…"
                onChange={(e) => setRecordFormulaId(e.target.value)}
              />
            </Field>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <Field label="Jumlah Dibuat" htmlFor="rec-qty">
                <Input
                  id="rec-qty"
                  value={recordQty}
                  onChange={(e) => setRecordQty(e.target.value)}
                  placeholder="Mis. 10"
                />
              </Field>
              <Field label="Satuan" htmlFor="rec-unit">
                <Input
                  id="rec-unit"
                  value={recordUnit}
                  onChange={(e) => setRecordUnit(e.target.value)}
                  placeholder="Mis. kapsul / botol"
                />
              </Field>
            </div>
            <Button
              type="button"
              size="sm"
              loading={createRecordMutation.isPending}
              disabled={!recordFormulaId}
              iconLeft={<FlaskConical className="h-3.5 w-3.5" />}
              onClick={() => createRecordMutation.mutate()}
            >
              Catat Peracikan & Terbitkan BUD
            </Button>
          </div>
        </div>
      )}

      {recordItems.length === 0 ? (
        <EmptyState
          icon={<FlaskConical className="h-5 w-5" aria-hidden="true" />}
          title="Belum ada batch racikan tercatat"
          description="Catat formula dan hasil peracikan obat untuk memantau Beyond-Use Date."
        />
      ) : (
        <div className="space-y-3">
          <div className="space-y-2">
            {recordItems.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-white px-4 py-3 text-sm"
              >
                <div>
                  <p className="font-mono text-xs font-semibold text-ink">{r.batch_code}</p>
                  <p className="text-xs text-ink-soft">
                    {r.formula_name ?? 'Obat Racikan'} · {r.prepared_quantity} {r.unit_label}
                  </p>
                </div>
                <Badge tone="warn">BUD: {r.beyond_use_date}</Badge>
              </div>
            ))}
          </div>
          <div className="overflow-hidden rounded-xl border border-line bg-white">
            <TablePagination
              {...recordMeta}
              pageSizeOptions={[10, 25, 50]}
              onPageChange={recordsPagination.setPage}
              onPageSizeChange={recordsPagination.setPageSize}
            />
          </div>
        </div>
      )}
    </Panel>
  );
}
