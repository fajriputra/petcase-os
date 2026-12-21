'use client';

import { Stethoscope } from 'lucide-react';
import { EmptyState } from '@/components/ui/feedback';
import { Badge, Panel } from '@/components/ui/panel';
import { formatDateTime } from '@/lib/format';
import type { PortalEncounterSummaryItem } from './portal.types';

export function PortalVisitSummariesSection({
  encounters,
}: {
  encounters: PortalEncounterSummaryItem[];
}) {
  return (
    <Panel
      title={`Ringkasan Kunjungan Dokter Hewan (${encounters.length})`}
      description="Riwayat kunjungan klinis yang telah difinalisasi oleh dokter hewan."
    >
      {encounters.length === 0 ? (
        <EmptyState
          compact
          icon={<Stethoscope className="h-5 w-5" aria-hidden="true" />}
          title="Belum ada ringkasan kunjungan dokter"
          description="Ringkasan pemeriksaan dokter yang sudah difinalisasi akan tampil otomatis di sini."
        />
      ) : (
        <div className="space-y-3">
          {encounters.map((enc) => (
            <div key={enc.id} className="rounded-xl border border-line bg-paper/40 p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-ink">
                  {enc.chief_complaint || 'Pemeriksaan Kesehatan'}
                </p>
                <Badge tone="forest">{enc.branch_name ?? 'Klinik Hewan'}</Badge>
              </div>
              <p className="mt-1 text-ink-mute">
                {formatDateTime(enc.occurred_at)}
                {enc.attending_vet_name ? ` · drh. ${enc.attending_vet_name}` : ''}
              </p>
              {enc.diagnoses.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {enc.diagnoses.map((d) => (
                    <Badge key={`${enc.id}-${d.code}`} tone={d.is_primary ? 'clay' : 'neutral'}>
                      {d.display_name}
                    </Badge>
                  ))}
                </div>
              )}
              {enc.assessment && (
                <p className="mt-2 leading-relaxed text-ink-soft">
                  <strong className="text-ink">Penilaian:</strong> {enc.assessment}
                </p>
              )}
              {enc.plan && (
                <p className="mt-1 leading-relaxed text-ink-soft">
                  <strong className="text-ink">Rencana perawatan:</strong> {enc.plan}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}
