'use client';

import { useMutation } from '@tanstack/react-query';
import { Activity, Plus } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { EmptyState } from '@/components/ui/feedback';
import { Field, Input, Textarea } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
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
  const [activeDrawer, setActiveDrawer] = useState<'none' | 'note' | 'recovery'>('none');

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
        body: {
          findings: vals.findings.trim(),
          procedure_steps: vals.procedure_steps.trim(),
          closure_notes: vals.closure_notes?.trim() || undefined,
        },
      });
    },
    onSuccess: async () => {
      toast.success('Catatan tindakan bedah berhasil disimpan.');
      noteForm.reset({ findings: '', procedure_steps: '', closure_notes: '' });
      setActiveDrawer('none');
      await onSaved();
    },
    onError: (err) => {
      const msg = describeApiError(err, 'Gagal menyimpan catatan bedah.');
      toast.error(msg);
      onError(msg);
    },
  });

  const recMut = useMutation({
    mutationFn: async (vals: typeof recForm.values) => {
      await apiRequest(`/surgeries/${surgery.id}/recovery`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          status_summary: vals.status_summary.trim(),
          pain_score_notes: vals.pain_score_notes?.trim() || undefined,
        },
      });
    },
    onSuccess: async () => {
      toast.success('Catatan pemulihan pasca-operasi berhasil disimpan.');
      recForm.reset({ status_summary: '', pain_score_notes: '' });
      setActiveDrawer('none');
      await onSaved();
    },
    onError: (err) => {
      const msg = describeApiError(err, 'Gagal menyimpan catatan pemulihan.');
      toast.error(msg);
      onError(msg);
    },
  });

  return (
    <>
      <Panel
        title={`Catatan Operasi (${surgery.surgical_notes.length}) & Pemulihan (${surgery.recovery_records.length})`}
        description="Rekam temuan intra-operasi, langkah prosedur, penutupan luka, dan status pemulihan pasien."
        actions={
          canOperate && !isFrozen ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                iconLeft={<Plus className="h-3.5 w-3.5" />}
                onClick={() => {
                  noteForm.reset({ findings: '', procedure_steps: '', closure_notes: '' });
                  setActiveDrawer('note');
                }}
              >
                Catat Bedah
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                iconLeft={<Plus className="h-3.5 w-3.5" />}
                onClick={() => {
                  recForm.reset({ status_summary: '', pain_score_notes: '' });
                  setActiveDrawer('recovery');
                }}
              >
                Catat Pemulihan
              </Button>
            </div>
          ) : undefined
        }
      >
        {surgery.surgical_notes.length === 0 && surgery.recovery_records.length === 0 ? (
          <EmptyState
            compact
            icon={<Activity className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada catatan tindakan"
            description="Catatan operasi dan pemulihan pasca-bedah akan tampil di sini."
          />
        ) : (
          <div className="space-y-2.5">
            {surgery.surgical_notes.map((n) => (
              <div key={n.id} className="rounded-lg border border-line bg-white p-3.5 text-xs">
                <p className="font-semibold text-ink">Temuan: {n.findings}</p>
                <p className="mt-1 whitespace-pre-wrap text-ink-soft">{n.procedure_steps}</p>
                {n.closure_notes && (
                  <p className="mt-1 text-ink-mute">Penutupan luka: {n.closure_notes}</p>
                )}
              </div>
            ))}
            {surgery.recovery_records.map((r) => (
              <div key={r.id} className="rounded-lg border border-line bg-paper/50 p-3.5 text-xs">
                <p className="font-medium text-ink">Pemulihan: {r.status_summary}</p>
                {r.pain_score_notes && (
                  <p className="mt-1 text-ink-soft">Skor nyeri / analgesia: {r.pain_score_notes}</p>
                )}
                <p className="mt-1 text-[11px] text-ink-mute">
                  Dicatat: {formatDateTime(r.recorded_at)}
                </p>
              </div>
            ))}
          </div>
        )}
      </Panel>

      {/* Drawer Catat Bedah */}
      <Drawer
        open={activeDrawer === 'note' && !isFrozen}
        onClose={() => {
          if (!noteMut.isPending) setActiveDrawer('none');
        }}
        title="Catat Laporan Tindakan Bedah"
        description={`${surgery.procedure_name} · Pasien ${surgery.pet_name ?? surgery.pet_id}`}
        size="lg"
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={noteMut.isPending}
              onClick={() => setActiveDrawer('none')}
            >
              Batal
            </Button>
            <Button type="submit" form="surgery-note-drawer-form" loading={noteMut.isPending}>
              Simpan Catatan Bedah
            </Button>
          </>
        }
      >
        <form
          id="surgery-note-drawer-form"
          noValidate
          className="space-y-4"
          onSubmit={noteForm.handleSubmit((v) => noteMut.mutate(v))}
        >
          <Field
            label="Temuan Selama Tindakan"
            htmlFor="note-findings"
            required
            error={noteForm.errors.findings}
          >
            <Input
              id="note-findings"
              placeholder="Masukkan temuan selama tindakan operasi"
              value={noteForm.values.findings}
              invalid={Boolean(noteForm.errors.findings)}
              onChange={(e) => noteForm.setValue('findings', e.target.value)}
            />
          </Field>
          <Field
            label="Langkah Prosedur Operasi"
            htmlFor="note-steps"
            required
            error={noteForm.errors.procedure_steps}
          >
            <Textarea
              id="note-steps"
              placeholder="Deskripsikan insisi, eksplorasi, hemostasis, dan langkah utama operasi…"
              rows={5}
              value={noteForm.values.procedure_steps}
              invalid={Boolean(noteForm.errors.procedure_steps)}
              onChange={(e) => noteForm.setValue('procedure_steps', e.target.value)}
            />
          </Field>
          <Field
            label="Catatan Penutupan Luka / Jahitan (opsional)"
            htmlFor="note-closure"
            error={noteForm.errors.closure_notes}
          >
            <Textarea
              id="note-closure"
              placeholder="Jenis benang, pola jahitan, dan instruksi balutan…"
              rows={2}
              value={noteForm.values.closure_notes ?? ''}
              onChange={(e) => noteForm.setValue('closure_notes', e.target.value)}
            />
          </Field>
        </form>
      </Drawer>

      {/* Drawer Catat Pemulihan */}
      <Drawer
        open={activeDrawer === 'recovery' && !isFrozen}
        onClose={() => {
          if (!recMut.isPending) setActiveDrawer('none');
        }}
        title="Catat Pemulihan Pasca-Operasi"
        description={`${surgery.procedure_name} · Pasien ${surgery.pet_name ?? surgery.pet_id}`}
        size="md"
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={recMut.isPending}
              onClick={() => setActiveDrawer('none')}
            >
              Batal
            </Button>
            <Button type="submit" form="surgery-recovery-drawer-form" loading={recMut.isPending}>
              Simpan Pemulihan
            </Button>
          </>
        }
      >
        <form
          id="surgery-recovery-drawer-form"
          noValidate
          className="space-y-4"
          onSubmit={recForm.handleSubmit((v) => recMut.mutate(v))}
        >
          <Field
            label="Ringkasan Kondisi Pemulihan"
            htmlFor="rec-summary"
            required
            error={recForm.errors.status_summary}
          >
            <Textarea
              id="rec-summary"
              placeholder="Mis. Pasien sadar penuh, refleks menelan baik, suhu stabil 38.2°C, ekstubasi mulus…"
              rows={4}
              value={recForm.values.status_summary}
              invalid={Boolean(recForm.errors.status_summary)}
              onChange={(e) => recForm.setValue('status_summary', e.target.value)}
            />
          </Field>
          <Field
            label="Skor Nyeri & Analgesia (opsional)"
            htmlFor="rec-pain"
            error={recForm.errors.pain_score_notes}
          >
            <Input
              id="rec-pain"
              placeholder="Mis. Skor nyeri 1/4, Meloxicam SC diberikan"
              value={recForm.values.pain_score_notes ?? ''}
              onChange={(e) => recForm.setValue('pain_score_notes', e.target.value)}
            />
          </Field>
        </form>
      </Drawer>
    </>
  );
}
