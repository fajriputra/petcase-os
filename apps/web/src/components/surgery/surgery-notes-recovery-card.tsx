'use client';

import { useMutation } from '@tanstack/react-query';
import { Activity } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Field, Input, Textarea } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import { apiRequest } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { createRecoverySchema, createSurgicalNoteSchema } from './surgery.schemas';
import type { SurgeryDetailItem } from './surgery.types';

export function SurgeryNotesRecoveryCard({
  surgery,
  orgId,
  branchId,
  canOperate,
  isFrozen,
  onSaved,
  onError,
}: {
  surgery: SurgeryDetailItem;
  orgId: string;
  branchId: string | undefined;
  canOperate: boolean;
  isFrozen: boolean;
  onSaved: () => Promise<void>;
  onError: (msg: string) => void;
}) {
  const noteForm = useZodForm(createSurgicalNoteSchema, {
    findings: '',
    procedure_steps: '',
    closure_notes: '',
  });
  const recForm = useZodForm(createRecoverySchema, {
    status_summary: '',
    pain_score_notes: '',
  });

  const noteMut = useMutation({
    mutationFn: async (vals: typeof noteForm.values) => {
      await apiRequest(`/surgeries/${surgery.id}/notes`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: vals,
      });
    },
    onSuccess: async () => {
      noteForm.reset();
      await onSaved();
    },
    onError: (e: Error) => onError(e.message),
  });

  const recMut = useMutation({
    mutationFn: async (vals: typeof recForm.values) => {
      await apiRequest(`/surgeries/${surgery.id}/recovery`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: vals,
      });
    },
    onSuccess: async () => {
      recForm.reset();
      await onSaved();
    },
    onError: (e: Error) => onError(e.message),
  });

  return (
    <Panel title="Catatan Operasi & Pemulihan">
      {canOperate && !isFrozen && (
        <form
          noValidate
          className="mb-4 space-y-3"
          onSubmit={noteForm.handleSubmit((v) => noteMut.mutate(v))}
        >
          <Field label="Temuan Selama Tindakan" error={noteForm.errors.findings}>
            <Input
              placeholder="Masukkan temuan selama tindakan"
              value={noteForm.values.findings}
              hasError={Boolean(noteForm.errors.findings)}
              onChange={(e) => noteForm.setValue('findings', e.target.value)}
            />
          </Field>
          <Field label="Langkah Prosedur" error={noteForm.errors.procedure_steps}>
            <Textarea
              placeholder="Tulis langkah prosedur…"
              rows={2}
              value={noteForm.values.procedure_steps}
              hasError={Boolean(noteForm.errors.procedure_steps)}
              onChange={(e) => noteForm.setValue('procedure_steps', e.target.value)}
            />
          </Field>
          <Button type="submit" size="sm" loading={noteMut.isPending}>
            Simpan Catatan Bedah
          </Button>
        </form>
      )}

      {canOperate && !isFrozen && (
        <form
          noValidate
          className="mb-4 space-y-2.5 border-t border-line pt-4"
          onSubmit={recForm.handleSubmit((v) => recMut.mutate(v))}
        >
          <Field label="Catatan Pemulihan Pasca-Operasi" error={recForm.errors.status_summary}>
            <Input
              placeholder="Masukkan catatan pemulihan pasca-operasi"
              value={recForm.values.status_summary}
              hasError={Boolean(recForm.errors.status_summary)}
              onChange={(e) => recForm.setValue('status_summary', e.target.value)}
            />
          </Field>
          <Button type="submit" size="sm" variant="secondary" loading={recMut.isPending}>
            Catat Pemulihan
          </Button>
        </form>
      )}

      {surgery.surgical_notes.length === 0 && surgery.recovery_records.length === 0 ? (
        <EmptyState
          compact
          icon={<Activity className="h-5 w-5" aria-hidden="true" />}
          title="Belum ada catatan tindakan"
          description="Catatan operasi dan pemulihan pasca-bedah akan tampil di sini."
        />
      ) : (
        <div className="space-y-2">
          {surgery.surgical_notes.map((n) => (
            <div key={n.id} className="rounded-lg border border-line p-3 text-xs">
              <p className="font-semibold text-ink">{n.findings}</p>
              <p className="mt-0.5 text-ink-soft">{n.procedure_steps}</p>
            </div>
          ))}
          {surgery.recovery_records.map((r) => (
            <div key={r.id} className="rounded-lg border border-line bg-paper/50 p-3 text-xs">
              <p className="font-medium text-ink">Pemulihan: {r.status_summary}</p>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}
