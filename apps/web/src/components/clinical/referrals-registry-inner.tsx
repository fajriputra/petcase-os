'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { FileOutput, Printer } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { printClinicalDocumentA4 } from '@/lib/print-document';
import { toast } from '@/stores/toast.store';

export function ReferralsRegistryInner({
  orgId,
  branchId,
}: {
  orgId: string;
  branchId: string | undefined;
}) {
  const [petId, setPetId] = useState('');
  const [referredTo, setReferredTo] = useState('');
  const [reason, setReason] = useState('');
  const [summary, setSummary] = useState('');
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
      apiRequest<Record<string, unknown>>('/referrals', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          pet_id: petId,
          referred_to_name: referredTo.trim(),
          referred_to_clinic: referredTo.trim(),
          reason: reason.trim(),
          clinical_summary: summary.trim(),
        },
      }),
    onSuccess: (res) => {
      setSavedDoc(res.data);
      toast.success('Surat rujukan klinis berhasil diterbitkan.');
    },
    onError: (e: unknown) => toast.error(describeApiError(e, 'Gagal menerbitkan surat rujukan.')),
  });

  const petOptions = (petsQuery.data ?? []).map((p) => ({ value: p.id, label: p.name }));

  return (
    <div className="space-y-6">
      <Panel
        title="Terbitkan Surat Rujukan Klinis"
        description="Buat surat rujukan resmi ke dokter spesialis atau rumah sakit hewan rujukan."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Pasien Hewan" htmlFor="ref-pet" required>
            <Select
              id="ref-pet"
              value={petId}
              options={petOptions}
              placeholder="Pilih pasien hewan…"
              onChange={(e) => setPetId(e.target.value)}
            />
          </Field>
          <Field label="Fasilitas / Dokter Tujuan" htmlFor="ref-to" required>
            <Input
              id="ref-to"
              value={referredTo}
              onChange={(e) => setReferredTo(e.target.value)}
              placeholder="Mis. RSH Jakarta — Bedah Ortopedi"
            />
          </Field>
        </div>
        <div className="mt-4 space-y-4">
          <Field label="Alasan Rujukan" htmlFor="ref-reason" required>
            <Input
              id="ref-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Mis. Evaluasi radiologi lanjutan & tindakan bedah"
            />
          </Field>
          <Field label="Ringkasan Klinis" htmlFor="ref-summary" required>
            <Textarea
              id="ref-summary"
              rows={4}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Tuliskan temuan pemeriksaan fisik, terapi yang telah diberikan, dan hasil penunjang (minimal 10 karakter)…"
            />
          </Field>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            type="button"
            loading={createMutation.isPending}
            disabled={
              !petId ||
              referredTo.trim().length < 2 ||
              reason.trim().length < 4 ||
              summary.trim().length < 10
            }
            iconLeft={<FileOutput className="h-4 w-4" />}
            onClick={() => createMutation.mutate()}
          >
            Terbitkan Surat Rujukan
          </Button>
          <Button
            type="button"
            variant="secondary"
            iconLeft={<Printer className="h-4 w-4" />}
            onClick={() => {
              const petName = (petsQuery.data ?? []).find((p) => p.id === petId)?.name ?? 'Pasien';
              printClinicalDocumentA4({
                heading: 'SURAT RUJUKAN KLINIS VETERINER',
                subtitle: 'Dokumen Rujukan Resmi Pawsnora',
                rows: [
                  { label: 'Pasien Hewan', value: petName },
                  {
                    label: 'Fasilitas / Dokter Tujuan',
                    value: String(savedDoc?.referred_to_name ?? (referredTo || '—')),
                  },
                  { label: 'Alasan Rujukan', value: String(savedDoc?.reason ?? (reason || '—')) },
                  { label: 'Tanggal Rujukan', value: new Date().toLocaleDateString('id-ID') },
                ],
                bodyTitle: 'Ringkasan Klinis & Terapi',
                bodyText: String(savedDoc?.clinical_summary ?? summary) || undefined,
                signerLeft: 'Dokter Perujuk',
                signerRight: 'Dokter Penerima Rujukan',
              });
            }}
          >
            Cetak Surat Rujukan A4
          </Button>
        </div>
      </Panel>

      {savedDoc && (
        <Panel title="Pratinjau Surat Rujukan">
          <div className="space-y-1.5 rounded-xl border border-line bg-paper/40 p-5 text-sm">
            <p className="font-semibold text-ink">
              Tujuan: {String(savedDoc.referred_to_name ?? referredTo)}
            </p>
            <p className="text-ink-soft">Alasan: {String(savedDoc.reason ?? reason)}</p>
            <p className="whitespace-pre-wrap text-ink-soft">
              {String(savedDoc.clinical_summary ?? summary)}
            </p>
          </div>
        </Panel>
      )}
    </div>
  );
}
