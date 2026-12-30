'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { PawPrint, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { extractList } from '@/lib/extract-list';
import { tenantQueryKey } from '@/lib/query-keys';
import type { BreedRow, SpeciesRow } from './catalogs.types';

export function SpeciesReferenceTab({ orgId }: { orgId: string }) {
  const [selectedSpeciesId, setSelectedSpeciesId] = useState<string>('');
  const [breedSearch, setBreedSearch] = useState('');
  const debouncedBreedSearch = useDebouncedValue(breedSearch, 300);
  const breedFilterKey = `${selectedSpeciesId}|${debouncedBreedSearch.trim()}`;
  const breedPag = useServerPagination(50, breedFilterKey);

  const speciesQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'catalog-species'),
    queryFn: async () =>
      extractList<SpeciesRow>(
        (await apiRequest<SpeciesRow[]>('/catalogs/species', { organizationId: orgId })).data,
      ),
    retry: false,
  });

  useEffect(() => {
    if (!selectedSpeciesId && speciesQuery.data && speciesQuery.data.length > 0) {
      setSelectedSpeciesId(speciesQuery.data[0]?.id ?? '');
    }
  }, [selectedSpeciesId, speciesQuery.data]);

  const breedsQuery = useQuery({
    queryKey: [
      ...tenantQueryKey(orgId, null, 'catalog-breeds', { speciesId: selectedSpeciesId }),
      debouncedBreedSearch.trim(),
      breedPag.page,
      breedPag.pageSize,
    ],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(breedPag.page),
        page_size: String(breedPag.pageSize),
      });
      if (debouncedBreedSearch.trim()) qs.set('q', debouncedBreedSearch.trim());
      const res = await apiRequest<BreedRow[]>(
        `/catalogs/species/${selectedSpeciesId}/breeds?${qs.toString()}`,
        { organizationId: orgId },
      );
      return { items: extractList<BreedRow>(res.data), meta: res.meta };
    },
    enabled: Boolean(selectedSpeciesId),
    retry: false,
  });

  const selectedSpecies = useMemo(
    () => speciesQuery.data?.find((s) => s.id === selectedSpeciesId) ?? null,
    [speciesQuery.data, selectedSpeciesId],
  );

  const breedItems = breedsQuery.data?.items ?? [];
  const breedMeta = breedPag.resolveMeta(breedsQuery.data?.meta, breedItems.length);

  const groupedBreeds = useMemo(() => {
    const map = new Map<string, BreedRow[]>();
    for (const breed of breedItems) {
      const firstChar = breed.name.trim().charAt(0).toUpperCase();
      const letter = /^[A-Z]$/.test(firstChar) ? firstChar : '#';
      const list = map.get(letter) ?? [];
      list.push(breed);
      map.set(letter, list);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [breedItems]);

  function handleSelectSpecies(speciesId: string) {
    setSelectedSpeciesId(speciesId);
    setBreedSearch('');
  }

  return (
    <div className="space-y-6">
      <Panel
        title="Spesies global"
        description="Katalog referensi standar (baca-saja) beserta jumlah ras terdaftar per spesies."
      >
        {speciesQuery.isLoading ? (
          <div className="flex flex-wrap gap-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-32" />
            ))}
          </div>
        ) : speciesQuery.isError ? (
          <ErrorState error={speciesQuery.error} onRetry={() => void speciesQuery.refetch()} />
        ) : !speciesQuery.data || speciesQuery.data.length === 0 ? (
          <EmptyState
            compact
            icon={<PawPrint className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada data spesies global"
          />
        ) : (
          <div className="flex flex-wrap gap-2">
            {speciesQuery.data.map((sp) => {
              const active = sp.id === selectedSpeciesId;
              return (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => handleSelectSpecies(sp.id)}
                  className={cn(
                    'inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm transition-all',
                    active
                      ? 'border-forest-700 bg-forest-700 font-medium text-white shadow-xs'
                      : 'border-line bg-white text-ink hover:border-forest-700/40 hover:bg-paper/60',
                  )}
                >
                  <span>{sp.name}</span>
                  <span
                    className={cn(
                      'font-mono text-[11px]',
                      active ? 'text-forest-100' : 'text-ink-mute',
                    )}
                  >
                    {sp.code}
                  </span>
                  {typeof sp.breed_count === 'number' && (
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums',
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-forest-50 text-forest-800 ring-1 ring-inset ring-forest-700/15',
                      )}
                    >
                      {sp.breed_count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </Panel>

      <Panel
        title={`Direktori Ras ${selectedSpecies ? `· ${selectedSpecies.name}` : ''} (${breedMeta.totalItems})`}
        description="Tersusun alfabetis A–Z dan tersedia otomatis saat registrasi hewan peliharaan baru."
        actions={
          <div className="relative w-full sm:w-64">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
              aria-hidden="true"
            />
            <Input
              value={breedSearch}
              onChange={(e) => setBreedSearch(e.target.value)}
              placeholder="Cari nama ras…"
              className="h-9 pl-9"
            />
          </div>
        }
      >
        {breedsQuery.isLoading && breedItems.length === 0 ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-20 w-full" />
            ))}
          </div>
        ) : breedsQuery.isError ? (
          <ErrorState error={breedsQuery.error} onRetry={() => void breedsQuery.refetch()} />
        ) : breedItems.length === 0 ? (
          <EmptyState
            compact
            icon={<PawPrint className="h-5 w-5" aria-hidden="true" />}
            title={
              debouncedBreedSearch.trim()
                ? `Ras "${debouncedBreedSearch.trim()}" tidak ditemukan`
                : 'Belum ada daftar ras untuk spesies ini'
            }
            description={
              debouncedBreedSearch.trim()
                ? 'Coba kata kunci lain atau bersihkan pencarian untuk melihat seluruh ras.'
                : 'Spesies ini belum memiliki entri ras di katalog referensi global.'
            }
            action={
              debouncedBreedSearch.trim() ? (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setBreedSearch('')}
                >
                  Reset pencarian
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="space-y-5">
            {groupedBreeds.length > 1 && (
              <div className="flex flex-wrap items-center gap-1 rounded-xl border border-line bg-paper/50 p-2">
                {groupedBreeds.map(([letter]) => (
                  <a
                    key={letter}
                    href={`#breed-group-${letter}`}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md font-mono text-xs font-semibold text-forest-800 transition-colors hover:bg-forest-700 hover:text-white"
                  >
                    {letter}
                  </a>
                ))}
              </div>
            )}

            <div className="space-y-4">
              {groupedBreeds.map(([letter, group]) => (
                <section
                  key={letter}
                  id={`breed-group-${letter}`}
                  className="rounded-xl border border-line bg-white p-3.5"
                >
                  <div className="mb-2.5 flex items-center justify-between border-b border-line pb-2">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-forest-50 font-display text-sm font-semibold text-forest-800 ring-1 ring-forest-700/15">
                        {letter}
                      </span>
                      <span className="text-xs font-medium text-ink-mute">
                        {group.length} ras pada halaman ini
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {group.map((breed) => (
                      <Badge key={breed.id} tone="forest">
                        {breed.name}
                      </Badge>
                    ))}
                  </div>
                </section>
              ))}
            </div>

            {breedItems.length > 0 && (
              <div className="overflow-hidden rounded-xl border border-line bg-white">
                <TablePagination
                  {...breedMeta}
                  pageSizeOptions={[25, 50, 100]}
                  onPageChange={breedPag.setPage}
                  onPageSizeChange={breedPag.setPageSize}
                />
              </div>
            )}
          </div>
        )}
      </Panel>
    </div>
  );
}
