'use client';

import { ExternalLink, MapPin } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import type { PublicDirectoryBranch } from './public.types';

const MAP_LIST_BATCH_SIZE = 8;

export function BranchInteractiveMap({ branches }: { branches: PublicDirectoryBranch[] }) {
  const mappable = useMemo(
    () =>
      branches.filter(
        (b) =>
          b.latitude !== null &&
          b.longitude !== null &&
          Number.isFinite(Number(b.latitude)) &&
          Number.isFinite(Number(b.longitude)),
      ),
    [branches],
  );

  const [selectedId, setSelectedId] = useState<string | null>(mappable[0]?.id ?? null);
  const [visibleCount, setVisibleCount] = useState(MAP_LIST_BATCH_SIZE);
  const listContainerRef = useRef<HTMLDivElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setVisibleCount(MAP_LIST_BATCH_SIZE);
    if (mappable.length > 0 && !mappable.some((b) => b.id === selectedId)) {
      setSelectedId(mappable[0]?.id ?? null);
    }
  }, [mappable, selectedId]);

  const hasMore = visibleCount < mappable.length;

  useEffect(() => {
    const sentinel = sentinelRef.current;
    const root = listContainerRef.current;
    if (!sentinel || !root || !hasMore) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleCount((prev) => Math.min(prev + MAP_LIST_BATCH_SIZE, mappable.length));
        }
      },
      { root, rootMargin: '80px', threshold: 0.1 },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, mappable.length]);

  if (mappable.length === 0) return null;

  const active = mappable.find((b) => b.id === selectedId) ?? mappable[0];
  if (!active) return null;

  const lat = Number(active.latitude);
  const lng = Number(active.longitude);
  // Rasio bbox melebar agar peta OpenStreetMap penuh responsif mengisi seluruh bingkai tanpa celah kosong.
  const deltaLat = 0.011;
  const deltaLng = 0.024;
  const bbox = `${(lng - deltaLng).toFixed(5)},${(lat - deltaLat).toFixed(5)},${(lng + deltaLng).toFixed(5)},${(lat + deltaLat).toFixed(5)}`;
  const osmUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat},${lng}`;
  const gmapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${lat},${lng}`)}`;

  const visibleBranches = mappable.slice(0, visibleCount);

  return (
    <section className="rounded-2xl border border-line bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="font-mono text-xs uppercase tracking-[0.1em] text-forest-700">
            Peta Interaktif Cabang
          </p>
          <p className="truncate text-sm font-semibold text-ink">
            {active.org_name} — {active.branch_name}
          </p>
        </div>
        <a
          href={gmapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-line-strong bg-paper/60 px-3 text-xs font-medium text-ink transition-colors hover:bg-paper-deep"
        >
          <span>Buka Rute Google Maps</span>
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </div>

      <div className="mt-3.5 grid gap-3.5 lg:grid-cols-[minmax(0,1.65fr)_minmax(280px,0.9fr)]">
        <div className="relative h-[300px] w-full overflow-hidden rounded-xl border border-line bg-paper sm:h-[360px] lg:h-[400px]">
          <iframe
            key={active.id}
            title={`Peta lokasi ${active.org_name} — ${active.branch_name}`}
            src={osmUrl}
            width="100%"
            height="100%"
            className="absolute inset-0 block h-full w-full border-0"
            loading="lazy"
          />
        </div>

        <div className="flex h-[300px] flex-col overflow-hidden rounded-xl border border-line bg-paper/30 sm:h-[360px] lg:h-[400px]">
          <div className="flex shrink-0 items-center justify-between border-b border-line bg-white/80 px-3 py-2 text-[11px] font-medium text-ink-soft">
            <span>Daftar Lokasi di Peta</span>
            <span className="font-mono tabular-nums text-ink-mute">
              {visibleBranches.length} / {mappable.length}
            </span>
          </div>

          <div ref={listContainerRef} className="flex-1 space-y-1.5 overflow-y-auto p-2">
            {visibleBranches.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setSelectedId(b.id)}
                className={cn(
                  'flex w-full items-start gap-2 rounded-xl border px-3 py-2.5 text-left transition-colors',
                  b.id === active.id
                    ? 'border-forest-700 bg-forest-50/90 text-ink shadow-2xs'
                    : 'border-line bg-white text-ink-soft hover:border-forest-600/40 hover:bg-paper/60',
                )}
              >
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-forest-700" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-ink">
                    {b.org_name} · {b.branch_name}
                  </p>
                  <p className="truncate text-[11px] text-ink-mute">
                    {[b.district, b.city, b.province].filter(Boolean).join(', ') ||
                      b.address ||
                      'Indonesia'}
                  </p>
                  {b.distance_km !== null && (
                    <p className="mt-0.5 font-mono text-[10px] font-semibold text-forest-700">
                      {b.distance_km.toFixed(1)} km dari lokasi Anda
                    </p>
                  )}
                </div>
              </button>
            ))}

            {hasMore && (
              <div ref={sentinelRef} className="py-2 text-center">
                <button
                  type="button"
                  onClick={() =>
                    setVisibleCount((prev) => Math.min(prev + MAP_LIST_BATCH_SIZE, mappable.length))
                  }
                  className="text-xs font-medium text-forest-700 hover:underline"
                >
                  Muat cabang lainnya ({mappable.length - visibleBranches.length} tersisa)…
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
