'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Stethoscope } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Field, Input } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { ENCOUNTER_OBSERVATION_INITIAL } from './clinical.constants';
import { addObservationSchema, type AddObservationValues } from './clinical.schemas';
import type { EncounterDetailPayload } from './clinical.types';

interface EncounterClinicalItemsPanelProps {
  orgId: string;
  branchId: string | undefined;
  encounter: EncounterDetailPayload;
  canDraft: boolean;
}

export function EncounterClinicalItemsPanel({
  orgId,
  branchId,
  encounter,
  canDraft,
}: EncounterClinicalItemsPanelProps) {
  const queryClient = useQueryClient();
  const [addingObs, setAddingObs] = useState(false);
  const obsForm = useZodForm(addObservationSchema, ENCOUNTER_OBSERVATION_INITIAL);

  const isLocked =
    encounter.status === 'FINALIZED' ||
    encounter.status === 'AMENDED' ||
    encounter.status === 'VOIDED';

  const addObsMutation = useMutation({
    mutationFn: (values: AddObservationValues) =>
      apiRequest(`/encounters/${encounter.id}/observations`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          code: values.code.trim(),
          display_name: values.display_name.trim(),
          value: values.value?.trim() || undefined,
          unit: values.unit?.trim() || undefined,
        },
      }),
    onSuccess: () => {
      toast.success('Observasi tanda vital ditambahkan.');
      obsForm.reset(ENCOUNTER_OBSERVATION_INITIAL);
      setAddingObs(false);
      void queryClient.invalidateQueries({ queryKey: ['encounters', orgId, encounter.id] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal mencatat observasi.')),
  });

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Panel
        title="Observasi & tanda vital"
        actions={
          !isLocked && canDraft ? (
            <Button size="sm" variant="secondary" onClick={() => setAddingObs((v) => !v)}>
              <Plus className="h-3.5 w-3.5" />
              Tambah observasi
            </Button>
          ) : undefined
        }
      >
        {addingObs && !isLocked && (
          <form
            noValidate
            onSubmit={obsForm.handleSubmit((v) => addObsMutation.mutate(v))}
            className="mb-4 space-y-3 rounded-lg border border-line bg-paper-deep/40 p-3.5"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Kode" htmlFor="obs-code" required error={obsForm.errors.code}>
                <Input
                  placeholder="Masukkan kode"
                  id="obs-code"
                  invalid={Boolean(obsForm.errors.code)}
                  value={obsForm.values.code}
                  onChange={(e) => obsForm.setValue('code', e.target.value)}
                />
              </Field>
              <Field
                label="Nama parameter"
                htmlFor="obs-name"
                required
                error={obsForm.errors.display_name}
              >
                <Input
                  placeholder="Masukkan nama parameter"
                  id="obs-name"
                  invalid={Boolean(obsForm.errors.display_name)}
                  value={obsForm.values.display_name}
                  onChange={(e) => obsForm.setValue('display_name', e.target.value)}
                />
              </Field>
              <Field label="Nilai" htmlFor="obs-val" error={obsForm.errors.value}>
                <Input
                  id="obs-val"
                  placeholder="38.5"
                  invalid={Boolean(obsForm.errors.value)}
                  value={obsForm.values.value ?? ''}
                  onChange={(e) => obsForm.setValue('value', e.target.value)}
                />
              </Field>
              <Field label="Satuan" htmlFor="obs-unit">
                <Input
                  id="obs-unit"
                  placeholder="C / bpm / kg"
                  value={obsForm.values.unit ?? ''}
                  onChange={(e) => obsForm.setValue('unit', e.target.value)}
                />
              </Field>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" size="sm" variant="ghost" onClick={() => setAddingObs(false)}>
                Batal
              </Button>
              <Button type="submit" size="sm" loading={addObsMutation.isPending}>
                Simpan
              </Button>
            </div>
          </form>
        )}

        {encounter.observations.length === 0 ? (
          <EmptyState
            compact
            icon={<Stethoscope className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada tanda vital"
          />
        ) : (
          <ul className="divide-y divide-line text-sm">
            {encounter.observations.map((o) => (
              <li key={o.id} className="flex items-center justify-between py-2.5">
                <div>
                  <span className="font-medium text-ink">{o.display_name}</span>
                  <span className="ml-2 font-mono text-xs text-ink-mute">{o.code}</span>
                </div>
                <div className="text-right">
                  <span className="font-mono font-semibold text-forest-800">
                    {o.value ?? o.value_text ?? '—'} {o.unit ?? ''}
                  </span>
                  <div className="text-[11px] text-ink-mute">{formatDateTime(o.observed_at)}</div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Diagnosis & prosedur terlaksana">
        <div className="space-y-4">
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-mute">
              Diagnosis ({encounter.diagnoses.length})
            </h3>
            {encounter.diagnoses.length === 0 ? (
              <EmptyState
                compact
                icon={<Stethoscope className="h-5 w-5" aria-hidden="true" />}
                title="Belum ada diagnosis"
              />
            ) : (
              <ul className="space-y-1.5 text-sm">
                {encounter.diagnoses.map((d) => (
                  <li
                    key={d.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded border border-line px-3 py-2"
                  >
                    <span>
                      <strong className="font-mono text-xs">{d.code}</strong> · {d.display_name}
                    </span>
                    <div className="flex gap-1.5">
                      {d.is_primary && <Badge tone="forest">Utama</Badge>}
                      <Badge tone="neutral">{d.certainty}</Badge>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-mute">
              Prosedur & tindakan ({encounter.procedures.length})
            </h3>
            {encounter.procedures.length === 0 ? (
              <EmptyState
                compact
                icon={<Stethoscope className="h-5 w-5" aria-hidden="true" />}
                title="Belum ada prosedur"
              />
            ) : (
              <ul className="space-y-1.5 text-sm">
                {encounter.procedures.map((p) => (
                  <li key={p.id} className="rounded border border-line px-3 py-2">
                    <div className="font-medium text-ink">{p.name}</div>
                    {p.notes && <div className="text-xs text-ink-soft">{p.notes}</div>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </Panel>
    </div>
  );
}
