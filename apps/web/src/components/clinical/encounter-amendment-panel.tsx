'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { FilePlus2, Stethoscope } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import {
  AMENDMENT_SECTION_OPTIONS,
  AMENDMENT_TYPE_OPTIONS,
  ENCOUNTER_AMENDMENT_INITIAL,
} from './clinical.constants';
import { createAmendmentSchema, type CreateAmendmentValues } from './clinical.schemas';
import type { EncounterDetailPayload } from './clinical.types';

interface EncounterAmendmentPanelProps {
  orgId: string;
  branchId: string | undefined;
  encounter: EncounterDetailPayload;
  canAmend: boolean;
}

export function EncounterAmendmentPanel({
  orgId,
  branchId,
  encounter,
  canAmend,
}: EncounterAmendmentPanelProps) {
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(false);
  const form = useZodForm(createAmendmentSchema, ENCOUNTER_AMENDMENT_INITIAL);

  const isFinalized = encounter.status === 'FINALIZED' || encounter.status === 'AMENDED';

  const mutation = useMutation({
    mutationFn: (values: CreateAmendmentValues) =>
      apiRequest(`/encounters/${encounter.id}/amendments`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        idempotencyKey: `amend-${encounter.id}-${Date.now()}`,
        body: {
          amendment_type: values.amendment_type,
          target_section: values.target_section || undefined,
          amended_content: values.amended_content.trim(),
          reason: values.reason.trim(),
        },
      }),
    onSuccess: () => {
      toast.success('Catatan amandemen medis berhasil ditambahkan.');
      form.reset(ENCOUNTER_AMENDMENT_INITIAL);
      setAdding(false);
      void queryClient.invalidateQueries({ queryKey: ['encounters', orgId, encounter.id] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menambahkan amandemen medis.')),
  });

  if (!isFinalized) return null;

  return (
    <Panel
      title="Catatan Amandemen Medis"
      description="Setiap koreksi atau tambahan pasca-finalisasi disimpan sebagai entri baru tanpa menimpa catatan asli."
      actions={
        canAmend ? (
          <Button size="sm" variant="secondary" onClick={() => setAdding((v) => !v)}>
            <FilePlus2 className="h-3.5 w-3.5" />
            Tambah amandemen
          </Button>
        ) : undefined
      }
    >
      {adding && (
        <form
          noValidate
          onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
          className="mb-5 space-y-3 rounded-lg border border-line bg-paper-deep/40 p-4"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Jenis amandemen" htmlFor="am-type" required>
              <Select
                placeholder="Pilih jenis amandemen…"
                id="am-type"
                value={form.values.amendment_type}
                onChange={(e) =>
                  form.setValue(
                    'amendment_type',
                    e.target.value as CreateAmendmentValues['amendment_type'],
                  )
                }
              >
                {AMENDMENT_TYPE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Bagian SOAP terkait" htmlFor="am-sec">
              <Select
                placeholder="Pilih bagian soap terkait…"
                id="am-sec"
                value={form.values.target_section ?? ''}
                onChange={(e) => form.setValue('target_section', e.target.value)}
              >
                {AMENDMENT_SECTION_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Alasan amandemen" htmlFor="am-reason" required error={form.errors.reason}>
            <Input
              id="am-reason"
              placeholder="Contoh: Hasil pemeriksaan laboratorium baru diterima"
              invalid={Boolean(form.errors.reason)}
              value={form.values.reason}
              onChange={(e) => form.setValue('reason', e.target.value)}
            />
          </Field>
          <Field
            label="Isi tambahan / koreksi"
            htmlFor="am-content"
            required
            error={form.errors.amended_content}
          >
            <Textarea
              placeholder="Tulis isi tambahan / koreksi…"
              id="am-content"
              rows={3}
              invalid={Boolean(form.errors.amended_content)}
              value={form.values.amended_content}
              onChange={(e) => form.setValue('amended_content', e.target.value)}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" size="sm" variant="ghost" onClick={() => setAdding(false)}>
              Batal
            </Button>
            <Button type="submit" size="sm" loading={mutation.isPending}>
              Simpan amandemen
            </Button>
          </div>
        </form>
      )}

      {encounter.amendments.length === 0 ? (
        <EmptyState
          compact
          icon={<Stethoscope className="h-5 w-5" aria-hidden="true" />}
          title="Belum ada amandemen medis"
          description="Catatan tambahan atau koreksi pasca-finalisasi akan muncul di sini."
        />
      ) : (
        <ol className="space-y-3">
          {encounter.amendments.map((am) => (
            <li key={am.id} className="rounded-lg border border-line bg-paper-deep/20 p-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="ochre">{formatEnumLabel(am.amendment_type)}</Badge>
                  {am.target_section && (
                    <Badge tone="neutral">{formatEnumLabel(am.target_section)}</Badge>
                  )}
                  <span className="text-xs font-medium text-ink">
                    oleh {am.author_name ?? 'Klinisi'}
                  </span>
                </div>
                <span className="text-xs text-ink-mute">{formatDateTime(am.created_at)}</span>
              </div>
              <p className="mt-2 whitespace-pre-wrap text-ink">{am.amended_content}</p>
              <p className="mt-1.5 text-xs text-ink-soft">Alasan: {am.reason}</p>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}
