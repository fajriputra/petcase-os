'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BedDouble } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Alert, EmptyState } from '@/components/ui/feedback';
import { Field, Input, Select } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import { apiRequest } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import {
  ACUITY_META,
  ADMISSION_STATUS_META,
  DISCHARGE_OUTCOME_OPTIONS,
} from './hospital.constants';
import { createMonitoringSchema } from './hospital.schemas';
import type { AdmissionDetailItem, AdmissionDetailPanelProps } from './hospital.types';

export function AdmissionDetailPanel({
  orgId,
  branchId,
  admissionId,
  canRecordCare,
  canManageAdmission,
}: AdmissionDetailPanelProps) {
  const qc = useQueryClient();
  const [outcome, setOutcome] = useState<'DISCHARGED' | 'TRANSFERRED' | 'DECEASED'>('DISCHARGED');
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const detailQuery = useQuery({
    queryKey: ['admission-detail', orgId, admissionId],
    queryFn: async () =>
      (
        await apiRequest<AdmissionDetailItem>(`/admissions/${admissionId}`, {
          organizationId: orgId,
          branchId,
        })
      ).data,
  });

  const monForm = useZodForm(createMonitoringSchema, {
    observation_code: 'TEMP',
    numeric_value: '',
    unit: 'C',
    text_value: '',
  });

  const monMut = useMutation({
    mutationFn: async (vals: typeof monForm.values) => {
      await apiRequest(`/admissions/${admissionId}/monitorings`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          observation_code: vals.observation_code,
          numeric_value: vals.numeric_value || undefined,
          unit: vals.unit || undefined,
          text_value: vals.text_value || undefined,
        },
      });
    },
    onSuccess: async () => {
      monForm.reset();
      await qc.invalidateQueries({ queryKey: ['admission-detail', orgId, admissionId] });
    },
    onError: (e: Error) => setErrMsg(e.message),
  });

  const dischargeMut = useMutation({
    mutationFn: async (version: number) => {
      await apiRequest(`/admissions/${admissionId}/discharge`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: { version, outcome_status: outcome },
      });
    },
    onSuccess: async () => {
      setErrMsg(null);
      await qc.invalidateQueries({ queryKey: ['admission-detail', orgId, admissionId] });
    },
    onError: (e: Error) => setErrMsg(e.message),
  });

  const adm = detailQuery.data;
  if (detailQuery.isLoading || !adm) {
    return <p className="text-sm text-ink-soft">Memuat rekam rawat inap…</p>;
  }

  const st = ADMISSION_STATUS_META[adm.status] ?? { label: adm.status, tone: 'neutral' as const };
  const ac = ACUITY_META[adm.acuity_level] ?? {
    label: adm.acuity_level,
    tone: 'neutral' as const,
  };
  const isTerminal = ['DISCHARGED', 'TRANSFERRED', 'DECEASED'].includes(adm.status);

  return (
    <div className="space-y-6">
      {errMsg && <Alert tone="danger">{errMsg}</Alert>}

      <Panel
        title={`Pasien: ${adm.pet_name ?? adm.pet_id}`}
        description={adm.reason ?? 'Catatan perawatan rawat inap'}
        actions={
          <>
            <Badge tone={st.tone}>{st.label}</Badge>
            <Badge tone={ac.tone}>{ac.label}</Badge>
          </>
        }
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-0.5 text-sm text-ink-soft">
            <p>Masuk: {new Date(adm.admitted_at).toLocaleString('id-ID')}</p>
            <p>
              Tempat tidur aktif:{' '}
              <span className="font-mono text-ink">{adm.active_bed_code ?? '—'}</span>
            </p>
          </div>
          {canManageAdmission && !isTerminal && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-full sm:w-auto sm:min-w-[220px]">
                <Select
                  placeholder="Pilih opsi…"
                  value={outcome}
                  options={DISCHARGE_OUTCOME_OPTIONS}
                  onChange={(e) =>
                    setOutcome(e.target.value as 'DISCHARGED' | 'TRANSFERRED' | 'DECEASED')
                  }
                />
              </div>
              <Button
                variant="secondary"
                loading={dischargeMut.isPending}
                onClick={() => dischargeMut.mutate(adm.version)}
              >
                Selesaikan Rawat Inap
              </Button>
            </div>
          )}
        </div>
      </Panel>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Panel title="Pemantauan Tanda Vital">
          {canRecordCare && !isTerminal && (
            <form
              noValidate
              className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4"
              onSubmit={monForm.handleSubmit((v) => monMut.mutate(v))}
            >
              <Field label="Parameter" error={monForm.errors.observation_code}>
                <Input
                  value={monForm.values.observation_code}
                  hasError={Boolean(monForm.errors.observation_code)}
                  onChange={(e) => monForm.setValue('observation_code', e.target.value)}
                  placeholder="Suhu"
                />
              </Field>
              <Field label="Nilai" error={monForm.errors.numeric_value}>
                <Input
                  value={monForm.values.numeric_value ?? ''}
                  hasError={Boolean(monForm.errors.numeric_value)}
                  onChange={(e) => monForm.setValue('numeric_value', e.target.value)}
                  placeholder="38.5"
                />
              </Field>
              <Field label="Satuan">
                <Input
                  value={monForm.values.unit ?? ''}
                  onChange={(e) => monForm.setValue('unit', e.target.value)}
                  placeholder="°C"
                />
              </Field>
              <div className="flex items-end">
                <Button type="submit" size="sm" loading={monMut.isPending}>
                  Catat
                </Button>
              </div>
            </form>
          )}
          {adm.monitorings.length === 0 ? (
            <EmptyState
              compact
              icon={<BedDouble className="h-5 w-5" aria-hidden="true" />}
              title="Belum ada pemantauan"
              description="Catat tanda vital pasien secara berkala selama perawatan."
            />
          ) : (
            <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
              {adm.monitorings.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between rounded-lg border border-line px-3.5 py-2.5 text-xs"
                >
                  <span className="font-mono font-semibold text-ink">{m.observation_code}</span>
                  <span className="text-ink">
                    {m.numeric_value ?? m.text_value ?? '—'} {m.unit ?? ''}
                  </span>
                  <span className="text-ink-soft">
                    {new Date(m.observed_at).toLocaleString('id-ID')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Panel>

        <Panel title="Riwayat Penempatan Tempat Tidur">
          {adm.bed_assignments.length === 0 ? (
            <EmptyState
              compact
              title="Belum ditempatkan"
              description="Riwayat penempatan dan pemindahan tempat tidur akan tampil di sini."
            />
          ) : (
            <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
              {adm.bed_assignments.map((ba) => (
                <div key={ba.id} className="rounded-lg border border-line px-3.5 py-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold text-ink">
                      {ba.bed_code} ({ba.ward_name})
                    </span>
                    <Badge tone={ba.released_at ? 'neutral' : 'ok'}>
                      {ba.released_at ? 'Selesai' : 'Aktif'}
                    </Badge>
                  </div>
                  <p className="mt-1 text-ink-soft">
                    Masuk: {new Date(ba.assigned_at).toLocaleString('id-ID')}
                    {ba.released_at
                      ? ` · Dilepas: ${new Date(ba.released_at).toLocaleString('id-ID')}`
                      : ''}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
