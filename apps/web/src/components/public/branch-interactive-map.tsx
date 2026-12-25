'use client';

import { ExternalLink, MapPin } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { BranchInteractiveMapCanvas } from './branch-interactive-map-canvas';
import type { BranchInteractiveMapProps } from './branch-interactive-map.types';
import { formatApproxDistanceKm } from './branch-interactive-map.utils';

const MAP_LIST_BATCH_SIZE = 8;

export function BranchInteractiveMap({
  branches,
  userCoords,
  hasActiveAreaFilter = false,
  onSearchArea,
  onResetArea,
}: BranchInteractiveMapProps) {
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

  if (mappable.length === 0 && !hasActiveAreaFilter) return null;

  const active = mappable.find((b) => b.id === selectedId) ?? mappable[0] ?? null;
  const gmapsUrl = active
    ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${Number(active.latitude)},${Number(active.longitude)}`)}`
    : null;

  const visibleBranches = mappable.slice(0, visibleCount);

  return (
    <section className="relative isolate z-0 rounded-2xl border border-line bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="font-mono text-xs uppercase tracking-[0.1em] text-forest-700">
            Peta Multi-Pin Interaktif
          </p>
          <p className="truncate text-sm font-semibold text-ink">
            {active
              ? `${active.org_name} — ${active.branch_name}`
              : 'Geser peta untuk melihat cabang di area lain'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="hidden items-center gap-2.5 text-[11px] text-ink-mute sm:flex">
            {userCoords && (
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-blue-600" aria-hidden="true" />
                Lokasi Anda
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-red-600" aria-hidden="true" />
              IGD
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-700" aria-hidden="true" />
              Unggulan
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-forest-700" aria-hidden="true" />
              Cabang
            </span>
          </div>
          {gmapsUrl && (
            <a
              href={gmapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="touch-press inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line-strong bg-paper/60 px-3 text-xs font-medium text-ink transition-colors hover:bg-paper-deep"
            >
              <span>Rute Google Maps</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          )}
        </div>
      </div>

      <div className="mt-3.5 grid gap-3.5 lg:grid-cols-[minmax(0,1.65fr)_minmax(280px,0.9fr)]">
        <BranchInteractiveMapCanvas
          branches={mappable}
          activeBranchId={active?.id ?? null}
          userCoords={userCoords}
          hasActiveAreaFilter={hasActiveAreaFilter}
          onSelectBranch={(id) => setSelectedId(id)}
          onSearchArea={onSearchArea}
          onResetArea={onResetArea}
        />

        <div className="flex h-[280px] flex-col overflow-hidden rounded-xl border border-line bg-paper/30 sm:h-[360px] lg:h-[430px]">
          <div className="flex shrink-0 items-center justify-between border-b border-line bg-white/80 px-3 py-2 text-[11px] font-medium text-ink-soft">
            <span>Daftar Lokasi di Peta</span>
            <span className="font-mono tabular-nums text-ink-mute">
              {visibleBranches.length} / {mappable.length}
            </span>
          </div>

          <div ref={listContainerRef} className="flex-1 space-y-1.5 overflow-y-auto p-2">
            {visibleBranches.map((b) => {
              const approxDist = formatApproxDistanceKm(b.distance_km);
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setSelectedId(b.id)}
                  className={cn(
                    'flex w-full items-start gap-2 rounded-xl border px-3 py-2.5 text-left transition-colors',
                    b.id === active?.id
                      ? 'border-forest-700 bg-forest-50/90 text-ink shadow-2xs'
                      : 'border-line bg-white text-ink-soft hover:border-forest-600/40 hover:bg-paper/60',
                  )}
                >
                  <MapPin
                    className={cn(
                      'mt-0.5 h-4 w-4 shrink-0',
                      b.is_emergency_ready ? 'text-danger-600' : 'text-forest-700',
                    )}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-ink">
                      {b.org_name} · {b.branch_name}
                    </p>
                    <p className="truncate text-[11px] text-ink-mute">
                      {[b.district, b.city, b.province].filter(Boolean).join(', ') ||
                        b.address ||
                        'Indonesia'}
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[10px]">
                      {typeof b.is_open_now === 'boolean' && (
                        <span
                          className={cn(
                            'font-medium',
                            b.is_open_now ? 'text-ok-700' : 'text-ink-mute',
                          )}
                        >
                          {b.is_open_now ? '● Buka' : '○ Tutup'}
                        </span>
                      )}
                      {approxDist && (
                        <span className="font-mono font-semibold text-forest-700">
                          {approxDist}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}

            {visibleBranches.length === 0 && (
              <p className="px-3 py-6 text-center text-xs text-ink-mute">
                Tidak ada cabang pada area peta ini. Geser peta atau klik Reset Area.
              </p>
            )}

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
