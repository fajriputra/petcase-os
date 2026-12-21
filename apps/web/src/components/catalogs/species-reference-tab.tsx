'use client';

import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { ErrorState, Skeleton } from '@/components/ui/feedback';
import { Badge, Panel } from '@/components/ui/panel';
import { apiRequest } from '@/lib/api-client';
import { tenantQueryKey } from '@/lib/query-keys';
import type { BreedRow, SpeciesRow } from './catalogs.types';
import { cn } from '@/lib/cn';

export function SpeciesReferenceTab({ orgId }: { orgId: string }) {
  const [selectedSpeciesId, setSelectedSpeciesId] = useState<string>('');

  const speciesQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'catalog-species'),
    queryFn: async () =>
      (await apiRequest<SpeciesRow[]>('/catalogs/species', { organizationId: orgId })).data,
    retry: false,
  });

  useEffect(() => {
    if (!selectedSpeciesId && speciesQuery.data && speciesQuery.data.length > 0) {
      setSelectedSpeciesId(speciesQuery.data[0]?.id ?? '');
    }
  }, [selectedSpeciesId, speciesQuery.data]);

  const breedsQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'catalog-breeds', { speciesId: selectedSpeciesId }),
    queryFn: async () =>
      (
        await apiRequest<BreedRow[]>(`/catalogs/species/${selectedSpeciesId}/breeds`, {
          organizationId: orgId,
        })
      ).data,
    enabled: Boolean(selectedSpeciesId),
    retry: false,
  });

  return (
    <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
      <Panel title="Spesies global" description="Katalog referensi standar (baca-saja)." flush>
        {speciesQuery.isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-9 w-full" />
            ))}
          </div>
        ) : speciesQuery.isError ? (
          <ErrorState error={speciesQuery.error} onRetry={() => void speciesQuery.refetch()} />
        ) : (
          <ul className="divide-y divide-line">
            {speciesQuery.data?.map((sp) => {
              const active = sp.id === selectedSpeciesId;
              return (
                <li key={sp.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedSpeciesId(sp.id)}
                    className={cn(
                      'flex w-full items-center justify-between px-4 py-3 text-left text-sm transition-colors',
                      active
                        ? 'bg-forest-50 font-medium text-forest-800'
                        : 'text-ink hover:bg-paper/60',
                    )}
                  >
                    <span>{sp.name}</span>
                    <span className="font-mono text-[11px] text-ink-mute">{sp.code}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Panel
        title="Daftar ras"
        description="Tersedia langsung saat registrasi hewan peliharaan baru."
      >
        {breedsQuery.isLoading ? (
          <div className="flex flex-wrap gap-2">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-7 w-28" />
            ))}
          </div>
        ) : breedsQuery.isError ? (
          <ErrorState error={breedsQuery.error} onRetry={() => void breedsQuery.refetch()} />
        ) : (
          <div className="flex flex-wrap gap-2">
            {breedsQuery.data?.map((breed) => (
              <Badge key={breed.id} tone="forest">
                {breed.name}
              </Badge>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}
