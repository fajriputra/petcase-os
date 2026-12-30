'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Lock, Save, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { CheckboxField } from '@/components/ui/checkbox-field';
import { Alert } from '@/components/ui/feedback';
import { Field, Input, Textarea } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import { ApiClientError, apiRequest, describeApiError } from '@/lib/api-client';
import { formatEnumLabel } from '@/lib/format';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import {
  finalizeEncounterSchema,
  soapDraftSchema,
  type FinalizeEncounterValues,
  type SoapDraftValues,
} from './clinical.schemas';
import type { EncounterDetailPayload, EncounterSoapEditorProps } from './clinical.types';

export function EncounterSoapEditor({
  orgId,
  branchId,
  encounter,
  canDraft,
  canFinalize,
}: EncounterSoapEditorProps) {
  const queryClient = useQueryClient();
  const [staleConflict, setStaleConflict] = useState(false);
  const [finalizeOpen, setFinalizeOpen] = useState(false);

  const isLocked =
    encounter.status === 'FINALIZED' ||
    encounter.status === 'AMENDED' ||
    encounter.status === 'VOIDED';
  const isSameBranch = Boolean(branchId) && encounter.branch_id === branchId;
  const canEditInActiveBranch = !isLocked && isSameBranch;

  const soapForm = useZodForm(soapDraftSchema, {
    chief_complaint: encounter.chief_complaint ?? '',
    subjective: encounter.subjective ?? '',
    objective: encounter.objective ?? '',
    assessment: encounter.assessment ?? '',
    plan: encounter.plan ?? '',
  });
  const resetSoap = soapForm.reset;

  useEffect(() => {
    resetSoap({
      chief_complaint: encounter.chief_complaint ?? '',
      subjective: encounter.subjective ?? '',
      objective: encounter.objective ?? '',
      assessment: encounter.assessment ?? '',
      plan: encounter.plan ?? '',
    });
  }, [encounter, resetSoap]);

  const finalizeForm = useZodForm(finalizeEncounterSchema, {
    attestation: false,
    finalization_note: '',
  });

  const saveDraftMutation = useMutation({
    mutationFn: (values: SoapDraftValues) =>
      apiRequest<EncounterDetailPayload>(`/encounters/${encounter.id}/draft`, {
        method: 'PATCH',
        organizationId: orgId,
        branchId,
        body: {
          version: encounter.version,
          chief_complaint: values.chief_complaint?.trim() || null,
          subjective: values.subjective ?? null,
          objective: values.objective ?? null,
          assessment: values.assessment ?? null,
          plan: values.plan ?? null,
        },
      }),
    onSuccess: () => {
      setStaleConflict(false);
      toast.success('Draf SOAP berhasil disimpan.');
      void queryClient.invalidateQueries({ queryKey: ['encounters', orgId, encounter.id] });
    },
    onError: (err) => {
      if (err instanceof ApiClientError && err.subCode === 'STALE_VERSION') {
        setStaleConflict(true);
        return;
      }
      toast.error(describeApiError(err, 'Gagal menyimpan draf SOAP.'));
    },
  });

  const finalizeMutation = useMutation({
    mutationFn: (values: FinalizeEncounterValues) =>
      apiRequest<EncounterDetailPayload>(`/encounters/${encounter.id}/finalize`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        idempotencyKey: `finalize-${encounter.id}-v${encounter.version}`,
        body: {
          version: encounter.version,
          attestation: values.attestation,
          finalization_note: values.finalization_note?.trim() || undefined,
        },
      }),
    onSuccess: () => {
      setFinalizeOpen(false);
      toast.success('Rekam medis telah difinalisasi dan dikunci secara permanen.');
      void queryClient.invalidateQueries({ queryKey: ['encounters', orgId, encounter.id] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal memfinalisasi rekam medis.')),
  });

  return (
    <Panel
      title="Catatan medis SOAP"
      description={
        isLocked
          ? 'Rekam medis ini sudah terkunci secara permanen. Gunakan bagian Amandemen untuk catatan tambahan.'
          : `Versi draf saat ini: v${encounter.version}`
      }
      actions={
        canEditInActiveBranch && (
          <div className="flex flex-wrap gap-2">
            {canDraft && (
              <Button
                size="sm"
                variant="secondary"
                type="submit"
                form="soap-draft-form"
                loading={saveDraftMutation.isPending}
              >
                <Save className="h-3.5 w-3.5" />
                Simpan draf
              </Button>
            )}
            {canFinalize && (
              <Button size="sm" onClick={() => setFinalizeOpen((v) => !v)}>
                <ShieldCheck className="h-3.5 w-3.5" />
                Finalisasi
              </Button>
            )}
          </div>
        )
      }
    >
      {!isLocked && !isSameBranch && (
        <div className="mb-4">
          <Alert tone="info">
            Kunjungan ini dicatat pada cabang lain. Pindahkan cabang aktif ke cabang kunjungan ini
            untuk mengubah draf, observasi, diagnosis, prosedur, atau melakukan finalisasi.
          </Alert>
        </div>
      )}

      {staleConflict && (
        <div className="mb-4">
          <Alert tone="danger">
            Versi SOAP telah diperbarui oleh pengguna/tab lain. Muat ulang halaman ini agar
            perubahan terakhir tidak tertimpa secara diam-diam.
          </Alert>
        </div>
      )}

      {isLocked && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-forest-200 bg-forest-50 px-3.5 py-2.5 text-xs text-forest-800">
          <Lock className="h-4 w-4 shrink-0" />
          <span>
            Rekam medis berstatus <strong>{formatEnumLabel(encounter.status)}</strong> —
            penyuntingan langsung dinonaktifkan untuk menjaga integritas medikolegal.
          </span>
        </div>
      )}

      {finalizeOpen && canEditInActiveBranch && (
        <form
          noValidate
          onSubmit={finalizeForm.handleSubmit((v) => finalizeMutation.mutate(v))}
          className="mb-5 space-y-3 rounded-lg border border-forest-300 bg-forest-50/60 p-4"
        >
          <p className="text-sm font-semibold text-forest-900">Konfirmasi finalisasi & atestasi</p>
          <p className="text-xs text-forest-800">
            Setelah difinalisasi, catatan SOAP, observasi, diagnosis, dan berkas lampiran akan
            dikunci permanen. Perubahan selanjutnya wajib dicatat sebagai amandemen medis.
          </p>
          <Field label="Catatan finalisasi (opsional)" htmlFor="fin-note">
            <Input
              id="fin-note"
              placeholder="Contoh: Diperiksa langsung oleh dokter jaga"
              value={finalizeForm.values.finalization_note ?? ''}
              onChange={(e) => finalizeForm.setValue('finalization_note', e.target.value)}
            />
          </Field>
          <CheckboxField
            name="attestation"
            label="Saya menyatakan bahwa seluruh catatan klinis di atas akurat dan siap difinalisasi."
            checked={finalizeForm.values.attestation}
            error={finalizeForm.errors.attestation}
            onChange={(e) => finalizeForm.setValue('attestation', e.target.checked)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" size="sm" variant="ghost" onClick={() => setFinalizeOpen(false)}>
              Batal
            </Button>
            <Button type="submit" size="sm" loading={finalizeMutation.isPending}>
              Kunci &amp; Finalisasi
            </Button>
          </div>
        </form>
      )}

      <form
        id="soap-draft-form"
        noValidate
        onSubmit={soapForm.handleSubmit((v) => saveDraftMutation.mutate(v))}
        className="space-y-4"
      >
        <Field label="Keluhan utama (Chief Complaint)" htmlFor="soap-cc">
          <Input
            placeholder="Masukkan keluhan utama (chief complaint)"
            id="soap-cc"
            disabled={isLocked || !canDraft}
            value={soapForm.values.chief_complaint ?? ''}
            onChange={(e) => soapForm.setValue('chief_complaint', e.target.value)}
          />
        </Field>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Subjective (S) — Anamnesis" htmlFor="soap-s">
            <Textarea
              placeholder="Tulis subjective (s) — anamnesis…"
              id="soap-s"
              rows={4}
              disabled={isLocked || !canDraft}
              value={soapForm.values.subjective ?? ''}
              onChange={(e) => soapForm.setValue('subjective', e.target.value)}
            />
          </Field>
          <Field label="Objective (O) — Pemeriksaan Fisik" htmlFor="soap-o">
            <Textarea
              placeholder="Tulis objective (o) — pemeriksaan fisik…"
              id="soap-o"
              rows={4}
              disabled={isLocked || !canDraft}
              value={soapForm.values.objective ?? ''}
              onChange={(e) => soapForm.setValue('objective', e.target.value)}
            />
          </Field>
          <Field label="Assessment (A) — Analisis & Diagnosis" htmlFor="soap-a">
            <Textarea
              placeholder="Tulis assessment (a) — analisis & diagnosis…"
              id="soap-a"
              rows={4}
              disabled={isLocked || !canDraft}
              value={soapForm.values.assessment ?? ''}
              onChange={(e) => soapForm.setValue('assessment', e.target.value)}
            />
          </Field>
          <Field label="Plan (P) — Rencana Terapi & Edukasi" htmlFor="soap-p">
            <Textarea
              placeholder="Tulis plan (p) — rencana terapi & edukasi…"
              id="soap-p"
              rows={4}
              disabled={isLocked || !canDraft}
              value={soapForm.values.plan ?? ''}
              onChange={(e) => soapForm.setValue('plan', e.target.value)}
            />
          </Field>
        </div>
      </form>
    </Panel>
  );
}
