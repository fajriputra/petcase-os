'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, PawPrint, Plus } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Field, Input, Select } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { toast } from '@/stores/toast.store';
import {
  ALLERGEN_CATEGORY_OPTIONS,
  DATA_PROVENANCE_LABELS,
  DATA_PROVENANCE_OPTIONS,
  PET_ALLERGY_INITIAL,
  SEVERITY_OPTIONS,
} from './patients.constants';
import { createAllergySchema, type CreateAllergyValues } from './patients.schemas';
import type { PetAllergyRecord } from './patients.types';
import { cn } from '@/lib/cn';

interface PetAllergyPanelProps {
  orgId: string;
  petId: string;
  allergies: PetAllergyRecord[];
  canManage: boolean;
}

export function PetAllergyPanel({ orgId, petId, allergies, canManage }: PetAllergyPanelProps) {
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(false);
  const form = useZodForm(createAllergySchema, PET_ALLERGY_INITIAL);

  const createMutation = useMutation({
    mutationFn: (values: CreateAllergyValues) =>
      apiRequest<PetAllergyRecord>(`/pets/${petId}/allergies`, {
        method: 'POST',
        organizationId: orgId,
        body: {
          allergen_name: values.allergen_name.trim(),
          allergen_category: values.allergen_category,
          severity: values.severity,
          provenance: values.provenance,
          reaction: values.reaction?.trim() || undefined,
          notes: values.notes?.trim() || undefined,
        },
      }),
    onSuccess: () => {
      toast.success('Catatan alergi berhasil ditambahkan.');
      form.reset(PET_ALLERGY_INITIAL);
      setAdding(false);
      void queryClient.invalidateQueries({ queryKey: ['pets', orgId, 'detail', petId] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menambahkan alergi.')),
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, is_active }: { id: string; is_active: boolean }) =>
      apiRequest(`/pets/${petId}/allergies/${id}`, {
        method: 'PATCH',
        organizationId: orgId,
        body: { is_active },
      }),
    onSuccess: () => {
      toast.success('Status alergi diperbarui.');
      void queryClient.invalidateQueries({ queryKey: ['pets', orgId, 'detail', petId] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal mengubah status alergi.')),
  });

  return (
    <Panel
      title="Alergi & peringatan klinis"
      description="Setiap catatan alergi wajib mencantumkan sumber kebenaran (provenance)."
      actions={
        canManage ? (
          <Button size="sm" variant="secondary" onClick={() => setAdding((v) => !v)}>
            <Plus className="h-3.5 w-3.5" />
            Catat alergi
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
            <Field
              label="Nama alergen"
              htmlFor="al-name"
              required
              error={form.errors.allergen_name}
            >
              <Input
                id="al-name"
                placeholder="Contoh: Amoxicillin / Ayam"
                invalid={Boolean(form.errors.allergen_name)}
                value={form.values.allergen_name}
                onChange={(e) => form.setValue('allergen_name', e.target.value)}
              />
            </Field>
            <Field label="Kategori" htmlFor="al-cat">
              <Select
                placeholder="Pilih kategori…"
                id="al-cat"
                value={form.values.allergen_category}
                onChange={(e) =>
                  form.setValue(
                    'allergen_category',
                    e.target.value as CreateAllergyValues['allergen_category'],
                  )
                }
              >
                {ALLERGEN_CATEGORY_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Tingkat keparahan" htmlFor="al-sev">
              <Select
                placeholder="Pilih tingkat keparahan…"
                id="al-sev"
                value={form.values.severity}
                onChange={(e) =>
                  form.setValue('severity', e.target.value as CreateAllergyValues['severity'])
                }
              >
                {SEVERITY_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Sumber data (Provenance)" htmlFor="al-prov" required>
              <Select
                placeholder="Pilih sumber data (provenance)…"
                id="al-prov"
                value={form.values.provenance}
                onChange={(e) =>
                  form.setValue('provenance', e.target.value as CreateAllergyValues['provenance'])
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
          <Field label="Reaksi yang teramati" htmlFor="al-react">
            <Input
              id="al-react"
              placeholder="Contoh: Ruam kulit, bengkak wajah, muntah"
              value={form.values.reaction ?? ''}
              onChange={(e) => form.setValue('reaction', e.target.value)}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setAdding(false)}>
              Batal
            </Button>
            <Button type="submit" size="sm" loading={createMutation.isPending}>
              Simpan alergi
            </Button>
          </div>
        </form>
      )}

      {allergies.length === 0 ? (
        <EmptyState
          compact
          icon={<PawPrint className="h-5 w-5" aria-hidden="true" />}
          title="Belum ada catatan alergi"
        />
      ) : (
        <ul className="space-y-2.5">
          {allergies.map((a) => (
            <li
              key={a.id}
              className={cn(
                'flex flex-wrap items-start justify-between gap-3 rounded-lg border p-3.5 text-sm',
                a.is_active
                  ? 'border-clay-300 bg-clay-50/50'
                  : 'border-line bg-paper-deep/30 opacity-75',
              )}
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <AlertTriangle
                    className={cn('h-4 w-4', a.is_active ? 'text-clay-700' : 'text-ink-muted')}
                  />
                  <span className="font-semibold text-ink">{a.allergen_name}</span>
                  <Badge
                    tone={a.severity === 'CRITICAL' || a.severity === 'SEVERE' ? 'clay' : 'ochre'}
                  >
                    {a.severity}
                  </Badge>
                  <Badge tone={a.provenance === 'CLINICIAN_VERIFIED' ? 'forest' : 'neutral'}>
                    {DATA_PROVENANCE_LABELS[a.provenance] ?? a.provenance}
                  </Badge>
                </div>
                {a.reaction && <p className="text-xs text-ink-soft">Reaksi: {a.reaction}</p>}
              </div>
              {canManage && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => toggleMutation.mutate({ id: a.id, is_active: !a.is_active })}
                  disabled={toggleMutation.isPending}
                >
                  {a.is_active ? 'Tandai nonaktif' : 'Aktifkan'}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
