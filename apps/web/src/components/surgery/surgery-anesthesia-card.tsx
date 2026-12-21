'use client';

import { useMutation } from '@tanstack/react-query';
import { Activity } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Field, Textarea } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import { apiRequest } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { createAnesthesiaSchema } from './surgery.schemas';
import type { SurgeryDetailItem } from './surgery.types';

export function SurgeryAnesthesiaCard({
  surgery,
  orgId,
  branchId,
  canAnesthesia,
  isFrozen,
  onSaved,
  onError,
}: {
  surgery: SurgeryDetailItem;
  orgId: string;
  branchId: string | undefined;
  canAnesthesia: boolean;
  isFrozen: boolean;
  onSaved: () => Promise<void>;
  onError: (msg: string) => void;
}) {
  const anesForm = useZodForm(createAnesthesiaSchema, {
    protocol_summary: '',
    complications: '',
  });

  const anesMut = useMutation({
    mutationFn: async (vals: typeof anesForm.values) => {
      await apiRequest(`/surgeries/${surgery.id}/anesthesia`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: vals,
      });
    },
    onSuccess: async () => {
      anesForm.reset();
      await onSaved();
    },
    onError: (e: Error) => onError(e.message),
  });

  return (
    <Panel title="Catatan Anestesi">
      {canAnesthesia && !isFrozen && (
        <form
          noValidate
          className="mb-4 space-y-3"
          onSubmit={anesForm.handleSubmit((v) => anesMut.mutate(v))}
        >
          <Field label="Ringkasan Protokol Anestesi" error={anesForm.errors.protocol_summary}>
            <Textarea
              placeholder="Tulis ringkasan protokol anestesi…"
              rows={2}
              value={anesForm.values.protocol_summary}
              hasError={Boolean(anesForm.errors.protocol_summary)}
              onChange={(e) => anesForm.setValue('protocol_summary', e.target.value)}
            />
          </Field>
          <Button type="submit" size="sm" loading={anesMut.isPending}>
            Simpan Catatan Anestesi
          </Button>
        </form>
      )}
      {surgery.anesthesia_records.length === 0 ? (
        <EmptyState
          compact
          icon={<Activity className="h-5 w-5" aria-hidden="true" />}
          title="Belum ada catatan anestesi"
          description="Catat protokol anestesi sebelum atau selama tindakan berlangsung."
        />
      ) : (
        <div className="space-y-2">
          {surgery.anesthesia_records.map((ar) => (
            <div key={ar.id} className="rounded-lg border border-line p-3 text-xs">
              <p className="font-medium text-ink">{ar.protocol_summary}</p>
              {ar.finalized_at && (
                <p className="mt-1 text-forest-700">
                  Terkunci: {new Date(ar.finalized_at).toLocaleString('id-ID')}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}
