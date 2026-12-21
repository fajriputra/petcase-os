'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Printer } from 'lucide-react';
import Link from 'next/link';
import { EncounterAmendmentPanel } from '@/components/clinical/encounter-amendment-panel';
import { EncounterClinicalItemsPanel } from '@/components/clinical/encounter-clinical-items-panel';
import { EncounterSoapEditor } from '@/components/clinical/encounter-soap-editor';
import {
  ENCOUNTER_STATUS_LABELS,
  ENCOUNTER_STATUS_TONES,
} from '@/components/clinical/clinical.constants';
import type { EncounterDetailPayload } from '@/components/clinical/clinical.types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { apiRequest } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';

export function EncounterDetailPageContent({
  orgId,
  orgSlug,
  branchId,
  encounterId,
  can,
}: {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  encounterId: string;
  can: (p: string) => boolean;
}) {
  const query = useQuery({
    queryKey: ['encounters', orgId, encounterId],
    queryFn: async () =>
      (
        await apiRequest<EncounterDetailPayload>(`/encounters/${encounterId}`, {
          organizationId: orgId,
          branchId,
        })
      ).data,
  });

  if (query.isLoading) {
    return <p className="text-sm text-ink-soft">Memuat rekam medis...</p>;
  }
  const encounter = query.data;
  if (!encounter) {
    return <p className="text-sm text-ink-soft">Rekam medis tidak ditemukan.</p>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href={`/org/${orgSlug}/clinical/encounters`}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-soft hover:text-forest-700"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Kembali ke daftar kunjungan
        </Link>
        <Button size="sm" variant="secondary" onClick={() => window.print()}>
          <Printer className="h-3.5 w-3.5" />
          Cetak ringkasan
        </Button>
      </div>

      <div className="rounded-xl border border-line bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/org/${orgSlug}/patients/${encounter.pet_id}`}
                className="font-display text-2xl font-semibold text-ink hover:text-forest-700 hover:underline"
              >
                {encounter.pet_name}
              </Link>
              <Badge tone="neutral">{encounter.species_name}</Badge>
              <Badge tone={ENCOUNTER_STATUS_TONES[encounter.status] ?? 'neutral'}>
                {ENCOUNTER_STATUS_LABELS[encounter.status] ?? encounter.status}
              </Badge>
            </div>
            <p className="mt-1 text-xs text-ink-soft">
              Pemilik: {encounter.owner_name ?? '—'} · Cabang: {encounter.branch_name ?? '—'} ·
              Waktu: {formatDateTime(encounter.occurred_at)}
            </p>
          </div>
          {encounter.finalized_at && (
            <div className="text-right text-xs text-ink-mute">
              <div>Difinalisasi: {formatDateTime(encounter.finalized_at)}</div>
              {encounter.finalization_note && <div>Catatan: {encounter.finalization_note}</div>}
            </div>
          )}
        </div>
      </div>

      <EncounterSoapEditor
        orgId={orgId}
        branchId={branchId}
        encounter={encounter}
        canDraft={can('clinical.encounter.draft')}
        canFinalize={can('clinical.encounter.finalize')}
      />

      <EncounterClinicalItemsPanel
        orgId={orgId}
        branchId={branchId}
        encounter={encounter}
        canDraft={can('clinical.encounter.draft')}
      />

      <EncounterAmendmentPanel
        orgId={orgId}
        branchId={branchId}
        encounter={encounter}
        canAmend={can('clinical.encounter.amend')}
      />
    </div>
  );
}
