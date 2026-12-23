'use client';

import { CheckCircle2, Star, Stethoscope } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Badge, Panel } from '@/components/ui/panel';
import { formatDateTime } from '@/lib/format';
import { PortalReviewModal, type PortalReviewTarget } from './portal-review-modal';
import type { PortalEncounterSummaryItem } from './portal.types';

export function PortalVisitSummariesSection({
  encounters,
}: {
  encounters: PortalEncounterSummaryItem[];
}) {
  const [reviewTarget, setReviewTarget] = useState<PortalReviewTarget | null>(null);
  const [reviewedIds, setReviewedIds] = useState<Record<string, true>>({});

  return (
    <>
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
            {encounters.map((enc) => {
              const canReview = Boolean(enc.organization_slug && enc.branch_code);
              const alreadyReviewed = Boolean(reviewedIds[enc.id]);
              return (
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
                  {canReview && (
                    <div className="mt-3 flex justify-end border-t border-line/70 pt-2.5">
                      {alreadyReviewed ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-forest-700">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Ulasan kunjungan terkirim
                        </span>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          iconLeft={<Star className="h-3.5 w-3.5 text-warn-500" />}
                          onClick={() =>
                            setReviewTarget({
                              org_slug: enc.organization_slug!,
                              branch_code: enc.branch_code!,
                              branch_name: enc.branch_name ?? 'Klinik Hewan',
                              verified_source_type: 'CLINIC_VISIT',
                              source_reference: enc.id,
                              subtitle: `Kunjungan ${formatDateTime(enc.occurred_at)}`,
                            })
                          }
                        >
                          Beri Ulasan Kunjungan ★
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Panel>

      <PortalReviewModal
        target={reviewTarget}
        onClose={() => setReviewTarget(null)}
        onSubmitted={(ref) => setReviewedIds((prev) => ({ ...prev, [ref]: true }))}
      />
    </>
  );
}
