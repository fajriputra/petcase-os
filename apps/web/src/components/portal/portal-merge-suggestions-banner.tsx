'use client';

import { GitMerge, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/panel';
import { useLinkClinicPet } from '@/hooks/use-portal-personal-pets';
import type { PetMergeSuggestion } from '@/lib/portal-pets.types';
import { formatMergeReasonLabel } from '@/lib/portal-pets.utils';

export interface PortalMergeSuggestionsBannerProps {
  suggestions: readonly PetMergeSuggestion[];
}

export function PortalMergeSuggestionsBanner({ suggestions }: PortalMergeSuggestionsBannerProps) {
  const linkMutation = useLinkClinicPet();
  const [mergingKey, setMergingKey] = useState<string | null>(null);

  if (suggestions.length === 0) return null;

  return (
    <section
      aria-label="Saran penggabungan profil anabul"
      className="space-y-3 rounded-2xl border border-amber-300/80 bg-gradient-to-r from-amber-50/90 via-paper to-forest-50/60 p-4"
    >
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
          <Sparkles className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink">
            Ditemukan {suggestions.length} profil anabul yang cocok dengan catatan klinik
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-ink-soft">
            Gabungkan profil pribadi Anda dengan data klinik agar seluruh riwayat vaksin, berat
            badan, alergi, dan kunjungan dokter menyatu dalam satu Health Passport terpadu.
          </p>
        </div>
      </div>

      <div className="space-y-2">
        {suggestions.map((item) => {
          const rowKey = `${item.user_pet_id}:${item.clinic_pet_id}`;
          const isRowMerging = linkMutation.isPending && mergingKey === rowKey;
          return (
            <div
              key={rowKey}
              className="flex flex-col gap-3 rounded-xl border border-amber-200/80 bg-white/95 p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="font-semibold text-ink">{item.user_pet_name}</span>
                  <span className="text-ink-mute">↔</span>
                  <span className="font-semibold text-forest-800">{item.clinic_pet_name}</span>
                  <Badge tone="warn">{formatMergeReasonLabel(item.match_reason)}</Badge>
                </div>
                <p className="text-xs text-ink-soft">
                  {item.species_label} · Klinik: <strong>{item.organization_name}</strong>
                </p>
              </div>

              <Button
                type="button"
                size="sm"
                variant="primary"
                loading={isRowMerging}
                disabled={linkMutation.isPending && !isRowMerging}
                loadingText="Menggabungkan…"
                iconLeft={<GitMerge className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => {
                  setMergingKey(rowKey);
                  linkMutation.mutate(
                    {
                      userPetId: item.user_pet_id,
                      organizationId: item.organization_id,
                      clinicPetId: item.clinic_pet_id,
                    },
                    {
                      onSettled: () => setMergingKey(null),
                    },
                  );
                }}
                className="shrink-0"
              >
                Gabungkan Profil
              </Button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
