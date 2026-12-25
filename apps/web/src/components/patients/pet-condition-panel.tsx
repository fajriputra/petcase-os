'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { PawPrint, Plus } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Field, Input, Select } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatEnumLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import {
  DATA_PROVENANCE_LABELS,
  DATA_PROVENANCE_OPTIONS,
  PET_CONDITION_INITIAL,
} from './patients.constants';
import { createConditionSchema, type CreateConditionValues } from './patients.schemas';
import type { PetConditionRecord } from './patients.types';

interface PetConditionPanelProps {
  orgId: string;
  petId: string;
  conditions: PetConditionRecord[];
  canManage: boolean;
}

export function PetConditionPanel({ orgId, petId, conditions, canManage }: PetConditionPanelProps) {
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(false);
  const form = useZodForm(createConditionSchema, PET_CONDITION_INITIAL);

  const createMutation = useMutation({
    mutationFn: (values: CreateConditionValues) =>
      apiRequest<PetConditionRecord>(`/pets/${petId}/conditions`, {
        method: 'POST',
        organizationId: orgId,
        body: {
          name: values.name.trim(),
          is_chronic: values.is_chronic,
          provenance: values.provenance,
          onset_date: values.onset_date || undefined,
          notes: values.notes?.trim() || undefined,
        },
      }),
    onSuccess: () => {
      toast.success('Kondisi medis berhasil dicatat.');
      form.reset(PET_CONDITION_INITIAL);
      setAdding(false);
      void queryClient.invalidateQueries({ queryKey: ['pets', orgId, 'detail', petId] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal mencatat kondisi medis.')),
  });

  const resolveMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiRequest(`/pets/${petId}/conditions/${id}`, {
        method: 'PATCH',
        organizationId: orgId,
        body: { status },
      }),
    onSuccess: () => {
      toast.success('Status kondisi medis diperbarui.');
      void queryClient.invalidateQueries({ queryKey: ['pets', orgId, 'detail', petId] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal memperbarui kondisi.')),
  });

  return (
    <Panel
      title="Kondisi medis & penyakit kronis"
      actions={
        canManage ? (
          <Button size="sm" variant="secondary" onClick={() => setAdding((v) => !v)}>
            <Plus className="h-3.5 w-3.5" />
            Tambah kondisi
          </Button>
        ) : undefined
      }
    >
      {adding && (
        <form
          noValidate
          onSubmit={form.handleSubmit((v) => createMutation.mutate(v))}
          className="mb-5 space-y-3 rounded-lg border border-line bg-paper-deep/40 p-4"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nama kondisi" htmlFor="cond-name" required error={form.errors.name}>
              <Input
                id="cond-name"
                placeholder="Contoh: Dermatitis Atopik / Penyakit Ginjal Kronis"
                invalid={Boolean(form.errors.name)}
                value={form.values.name}
                onChange={(e) => form.setValue('name', e.target.value)}
              />
            </Field>
            <Field label="Sumber data" htmlFor="cond-prov">
              <Select
                placeholder="Pilih sumber data…"
                id="cond-prov"
                value={form.values.provenance}
                onChange={(e) =>
                  form.setValue('provenance', e.target.value as CreateConditionValues['provenance'])
                }
              >
                {DATA_PROVENANCE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Tanggal mulai (opsional)" htmlFor="cond-onset">
              <Input
                id="cond-onset"
                type="date"
                value={form.values.onset_date ?? ''}
                onChange={(e) => form.setValue('onset_date', e.target.value)}
              />
            </Field>
            <label className="mt-6 flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                checked={form.values.is_chronic}
                onChange={(e) => form.setValue('is_chronic', e.target.checked)}
                className="h-4 w-4 rounded border-line text-forest-700"
              />
              Kondisi kronis (jangka panjang)
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setAdding(false)}>
              Batal
            </Button>
            <Button type="submit" size="sm" loading={createMutation.isPending}>
              Simpan kondisi
            </Button>
          </div>
        </form>
      )}

      {conditions.length === 0 ? (
        <EmptyState
          compact
          icon={<PawPrint className="h-5 w-5" aria-hidden="true" />}
          title="Belum ada catatan kondisi medis"
        />
      ) : (
        <ul className="space-y-2.5">
          {conditions.map((c) => (
            <li
              key={c.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-white px-4 py-3 text-sm"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-ink">{c.name}</span>
                  {c.is_chronic && <Badge tone="ochre">Kronis</Badge>}
                  <Badge tone={c.status === 'ACTIVE' ? 'forest' : 'neutral'}>
                    {formatEnumLabel(c.status)}
                  </Badge>
                  <Badge tone="neutral">
                    {DATA_PROVENANCE_LABELS[c.provenance] ?? formatEnumLabel(c.provenance)}
                  </Badge>
                </div>
                {c.onset_date && (
                  <p className="mt-0.5 text-xs text-ink-muted">Mulai: {c.onset_date}</p>
                )}
              </div>
              {canManage && c.status === 'ACTIVE' && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => resolveMutation.mutate({ id: c.id, status: 'RESOLVED' })}
                  disabled={resolveMutation.isPending}
                >
                  Tandai selesai
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
