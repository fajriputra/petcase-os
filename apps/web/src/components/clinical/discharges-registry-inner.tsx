'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { BookMarked, Printer } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import { apiRequest } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { printClinicalDocumentA4 } from '@/lib/print-document';
import { toast } from '@/stores/toast.store';

export function DischargesRegistryInner({
  orgId,
  branchId,
}: {
  orgId: string;
  branchId: string | undefined;
}) {
  const [petId, setPetId] = useState('');
  const [diagnosisSummary, setDiagnosisSummary] = useState('');
  const [homeCare, setHomeCare] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [savedDoc, setSavedDoc] = useState<Record<string, unknown> | null>(null);

  const petsQuery = useQuery({
    queryKey: ['patients', orgId, 'options'],
    queryFn: async () =>
      extractList<{ id: string; name: string }>(
        (await apiRequest<unknown>('/pets', { organizationId: orgId })).data,
      ),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest<Record<string, unknown>>('/discharge-summaries', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          pet_id: petId,
          diagnosis_summary: diagnosisSummary.trim(),
          home_care_instructions: homeCare.trim(),
          follow_up_date: followUpDate || undefined,
        },
      }),
    onSuccess: (res) => {
      setSavedDoc(res.data);
      toast.success('Ringkasan pulang pasien berhasil diterbitkan.');
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const petOptions = (petsQuery.data ?? []).map((p) => ({ value: p.id, label: p.name }));

  return (
    <div className="space-y-6">
      <Panel
        title="Terbitkan Ringkasan Pulang (Discharge Summary)"
        description="Siapkan panduan perawatan rumah, jadwal kontrol, dan tanda bahaya untuk pemilik anabul."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Pasien Hewan" htmlFor="dis-pet" required>
            <Select
              id="dis-pet"
              value={petId}
              options={petOptions}
              placeholder="Pilih pasien hewan…"
              onChange={(e) => setPetId(e.target.value)}
            />
          </Field>
          <Field label="Tanggal Kontrol Ulang" htmlFor="dis-followup">
            <Input
              id="dis-followup"
              type="date"
              value={followUpDate}
              onChange={(e) => setFollowUpDate(e.target.value)}
              placeholder="Pilih tanggal kontrol…"
            />
          </Field>
        </div>
        <div className="mt-4 space-y-4">
          <Field label="Ringkasan Diagnosis & Kondisi Pulang" htmlFor="dis-diag" required>
            <Textarea
              id="dis-diag"
              rows={3}
              value={diagnosisSummary}
              onChange={(e) => setDiagnosisSummary(e.target.value)}
              placeholder="Ringkasan kondisi klinis pasien saat dinyatakan boleh pulang…"
            />
          </Field>
          <Field label="Instruksi Perawatan di Rumah" htmlFor="dis-care" required>
            <Textarea
              id="dis-care"
              rows={4}
              value={homeCare}
              onChange={(e) => setHomeCare(e.target.value)}
              placeholder="Jadwal pemberian obat, pola pakan, pembatasan aktivitas, dan tanda bahaya…"
            />
          </Field>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            type="button"
            loading={createMutation.isPending}
            disabled={!petId || !diagnosisSummary.trim() || !homeCare.trim()}
            iconLeft={<BookMarked className="h-4 w-4" />}
            onClick={() => createMutation.mutate()}
          >
            Simpan Ringkasan Pulang
          </Button>
          <Button
            type="button"
            variant="secondary"
            iconLeft={<Printer className="h-4 w-4" />}
            onClick={() => {
              const petName = (petsQuery.data ?? []).find((p) => p.id === petId)?.name ?? 'Pasien';
              printClinicalDocumentA4({
                heading: 'RINGKASAN PULANG PASIEN (DISCHARGE SUMMARY)',
                subtitle: 'Panduan Perawatan Rumah — PetCare OS',
                rows: [
                  { label: 'Pasien Hewan', value: petName },
                  {
                    label: 'Tanggal Kontrol Ulang',
                    value: String(savedDoc?.follow_up_date ?? (followUpDate || 'Sesuai kebutuhan')),
                  },
                  { label: 'Tanggal Terbit', value: new Date().toLocaleDateString('id-ID') },
                ],
                bodyTitle: 'Ringkasan Diagnosis & Instruksi Perawatan Rumah',
                bodyText: [
                  diagnosisSummary ? `Diagnosis: ${diagnosisSummary}` : '',
                  homeCare ? `Perawatan di Rumah:\n${homeCare}` : '',
                ]
                  .filter(Boolean)
                  .join('\n\n'),
              });
            }}
          >
            Cetak Lembar Pulang A4
          </Button>
        </div>
      </Panel>

      {savedDoc && (
        <Panel title="Pratinjau Lembar Ringkasan Pulang">
          <div className="space-y-2 rounded-xl border border-line bg-paper/40 p-5 text-sm">
            <p className="font-semibold text-ink">
              Diagnosis: {String(savedDoc.diagnosis_summary ?? diagnosisSummary)}
            </p>
            <p className="whitespace-pre-wrap text-ink-soft">
              Perawatan Rumah: {String(savedDoc.home_care_instructions ?? homeCare)}
            </p>
          </div>
        </Panel>
      )}
    </div>
  );
}
