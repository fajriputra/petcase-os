'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { Printer, Syringe } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import { apiRequest } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { printClinicalDocumentA4 } from '@/lib/print-document';
import { toast } from '@/stores/toast.store';

export function VaccinationsRegistryInner({
  orgId,
  branchId,
}: {
  orgId: string;
  branchId: string | undefined;
}) {
  const [petId, setPetId] = useState('');
  const [vaccineName, setVaccineName] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [nextDueDate, setNextDueDate] = useState('');
  const [notes, setNotes] = useState('');
  const [lastSaved, setLastSaved] = useState<Record<string, unknown> | null>(null);

  const petsQuery = useQuery({
    queryKey: ['patients', orgId, 'options'],
    queryFn: async () =>
      extractList<{ id: string; name: string }>(
        (await apiRequest<unknown>('/pets', { organizationId: orgId })).data,
      ),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest<Record<string, unknown>>('/vaccinations', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          pet_id: petId,
          vaccine_name: vaccineName.trim(),
          batch_number: batchNumber.trim() || undefined,
          next_due_date: nextDueDate || undefined,
          notes: notes.trim() || undefined,
        },
      }),
    onSuccess: (res) => {
      setLastSaved(res.data);
      setVaccineName('');
      setBatchNumber('');
      setNotes('');
      toast.success('Catatan vaksinasi berhasil disimpan dan siap dicetak.');
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const petOptions = (petsQuery.data ?? []).map((p) => ({ value: p.id, label: p.name }));

  return (
    <div className="space-y-6">
      <Panel
        title="Catat Vaksinasi Baru"
        description="Simpan riwayat vaksin anabul beserta tanggal booster berikutnya untuk Buku Vaksin Digital."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Pasien Hewan" htmlFor="vac-pet" required>
            <Select
              id="vac-pet"
              value={petId}
              options={petOptions}
              placeholder="Pilih pasien hewan…"
              onChange={(e) => setPetId(e.target.value)}
            />
          </Field>
          <Field label="Nama Vaksin" htmlFor="vac-name" required>
            <Input
              id="vac-name"
              value={vaccineName}
              onChange={(e) => setVaccineName(e.target.value)}
              placeholder="Mis. Felocell 4 / Rabisin / DHPPiL"
            />
          </Field>
          <Field label="Nomor Batch / Lot" htmlFor="vac-batch">
            <Input
              id="vac-batch"
              value={batchNumber}
              onChange={(e) => setBatchNumber(e.target.value)}
              placeholder="Masukkan nomor lot botol vaksin…"
            />
          </Field>
          <Field label="Jadwal Booster Berikutnya" htmlFor="vac-due">
            <Input
              id="vac-due"
              type="date"
              value={nextDueDate}
              onChange={(e) => setNextDueDate(e.target.value)}
              placeholder="Pilih tanggal booster…"
            />
          </Field>
        </div>
        <div className="mt-4">
          <Field label="Catatan Klinis" htmlFor="vac-notes">
            <Input
              id="vac-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Catatan suhu tubuh atau reaksi pasca-vaksin…"
            />
          </Field>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            type="button"
            loading={createMutation.isPending}
            disabled={!petId || !vaccineName.trim()}
            iconLeft={<Syringe className="h-4 w-4" />}
            onClick={() => createMutation.mutate()}
          >
            Simpan Catatan Vaksinasi
          </Button>
          <Button
            type="button"
            variant="secondary"
            iconLeft={<Printer className="h-4 w-4" />}
            onClick={() => {
              const petName =
                (petsQuery.data ?? []).find((p) => p.id === petId)?.name ??
                String(lastSaved?.pet_name ?? 'Pasien');
              printClinicalDocumentA4({
                heading: 'SERTIFIKAT VAKSINASI HEWAN',
                subtitle: 'Dokumen Resmi PetCare OS — Buku Vaksin Digital',
                rows: [
                  { label: 'Nama Pasien', value: petName },
                  {
                    label: 'Nama Vaksin',
                    value: String(lastSaved?.vaccine_name ?? (vaccineName || '—')),
                  },
                  {
                    label: 'Nomor Batch / Lot',
                    value: String(lastSaved?.batch_number ?? (batchNumber || '—')),
                  },
                  {
                    label: 'Jadwal Booster Berikutnya',
                    value: String(lastSaved?.next_due_date ?? (nextDueDate || '—')),
                  },
                  { label: 'Tanggal Cetak', value: new Date().toLocaleDateString('id-ID') },
                ],
                bodyTitle: 'Catatan Klinis Pasca-Vaksin',
                bodyText: String(lastSaved?.notes ?? notes) || undefined,
              });
            }}
          >
            Cetak Sertifikat A4
          </Button>
        </div>
      </Panel>

      {lastSaved && (
        <Panel title="Pratinjau Kartu Vaksinasi Terbit">
          <div className="rounded-xl border border-forest-700/25 bg-forest-50/40 p-5 text-sm">
            <p className="font-mono text-xs uppercase text-forest-700">
              Sertifikat Vaksinasi Veteriner
            </p>
            <p className="mt-2 font-semibold text-ink">
              Vaksin: {String(lastSaved.vaccine_name ?? '—')}
            </p>
            <p className="text-ink-soft">
              Batch: {String(lastSaved.batch_number ?? '—')} · Booster Berikutnya:{' '}
              {String(lastSaved.next_due_date ?? '—')}
            </p>
          </div>
        </Panel>
      )}
    </div>
  );
}
