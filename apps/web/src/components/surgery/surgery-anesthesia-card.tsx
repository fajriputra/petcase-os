'use client';

import { useMutation } from '@tanstack/react-query';
import { Activity, Plus } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { EmptyState } from '@/components/ui/feedback';
import { Field, Textarea } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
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
  const [drawerOpen, setDrawerOpen] = useState(false);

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
        body: {
          protocol_summary: vals.protocol_summary.trim(),
          complications: vals.complications?.trim() || undefined,
        },
      });
    },
    onSuccess: async () => {
      toast.success('Catatan anestesi berhasil disimpan.');
      anesForm.reset({ protocol_summary: '', complications: '' });
      setDrawerOpen(false);
      await onSaved();
    },
    onError: (err) => {
      const msg = describeApiError(err, 'Gagal menyimpan catatan anestesi.');
      toast.error(msg);
      onError(msg);
    },
  });

  return (
    <>
      <Panel
        title={`Catatan Anestesi (${surgery.anesthesia_records.length})`}
        description="Catat protokol premedikasi, induksi, pemeliharaan anestesi, dan komplikasi."
        actions={
          canAnesthesia && !isFrozen ? (
            <Button
              type="button"
              size="sm"
              iconLeft={<Plus className="h-3.5 w-3.5" />}
              onClick={() => {
                anesForm.reset({ protocol_summary: '', complications: '' });
                setDrawerOpen(true);
              }}
            >
              Catat Anestesi
            </Button>
          ) : undefined
        }
      >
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
              <div key={ar.id} className="rounded-lg border border-line bg-white p-3.5 text-xs">
                <p className="whitespace-pre-wrap font-medium text-ink">{ar.protocol_summary}</p>
                {ar.complications && (
                  <p className="mt-1 text-clay-700">Komplikasi: {ar.complications}</p>
                )}
                {ar.finalized_at && (
                  <p className="mt-1 text-forest-700">
                    Terkunci: {formatDateTime(ar.finalized_at)}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </Panel>

      <Drawer
        open={drawerOpen && !isFrozen}
        onClose={() => {
          if (!anesMut.isPending) setDrawerOpen(false);
        }}
        title="Catat Protokol Anestesi"
        description={`${surgery.procedure_name} · Pasien ${surgery.pet_name ?? surgery.pet_id}`}
        size="md"
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={anesMut.isPending}
              onClick={() => setDrawerOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="surgery-anesthesia-drawer-form"
              loading={anesMut.isPending}
            >
              Simpan Catatan Anestesi
            </Button>
          </>
        }
      >
        <form
          id="surgery-anesthesia-drawer-form"
          noValidate
          className="space-y-4"
          onSubmit={anesForm.handleSubmit((v) => anesMut.mutate(v))}
        >
          <Field
            label="Ringkasan Protokol Anestesi"
            htmlFor="anes-proto"
            required
            error={anesForm.errors.protocol_summary}
          >
            <Textarea
              id="anes-proto"
              placeholder="Mis. Premedikasi Acepromazine + Butorphanol, Induksi Propofol IV, Maintenance Isoflurane 2%…"
              rows={4}
              value={anesForm.values.protocol_summary}
              invalid={Boolean(anesForm.errors.protocol_summary)}
              onChange={(e) => anesForm.setValue('protocol_summary', e.target.value)}
            />
          </Field>
          <Field
            label="Komplikasi / Catatan Pemantauan (opsional)"
            htmlFor="anes-comp"
            error={anesForm.errors.complications}
          >
            <Textarea
              id="anes-comp"
              placeholder="Contoh: Bradikardia ringan terkontrol dengan Atropin / Tidak ada komplikasi"
              rows={3}
              value={anesForm.values.complications ?? ''}
              onChange={(e) => anesForm.setValue('complications', e.target.value)}
            />
          </Field>
        </form>
      </Drawer>
    </>
  );
}
