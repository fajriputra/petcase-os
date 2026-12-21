'use client';

import { ExternalLink, MapPin } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/cn';
import type { PublicDirectoryBranch } from './public.types';

export function BranchInteractiveMap({ branches }: { branches: PublicDirectoryBranch[] }) {
  const mappable = branches.filter(
    (b) =>
      b.latitude !== null &&
      b.longitude !== null &&
      Number.isFinite(Number(b.latitude)) &&
      Number.isFinite(Number(b.longitude)),
  );
  const [selectedId, setSelectedId] = useState<string | null>(mappable[0]?.id ?? null);

  if (mappable.length === 0) return null;

  const active = mappable.find((b) => b.id === selectedId) ?? mappable[0];
  if (!active) return null;
  const lat = Number(active.latitude);
  const lng = Number(active.longitude);
  const delta = 0.015;
  const bbox = `${(lng - delta).toFixed(5)},${(lat - delta).toFixed(5)},${(lng + delta).toFixed(5)},${(lat + delta).toFixed(5)}`;
  const osmUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat},${lng}`;
  const gmapsUrl = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

  return (
    <section className="rounded-2xl border border-line bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.1em] text-forest-700">
            Peta Interaktif Cabang
          </p>
          <p className="text-sm font-semibold text-ink">
            {active.org_name} — {active.branch_name}
          </p>
        </div>
        <a
          href={gmapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line-strong bg-paper/60 px-3 text-xs font-medium text-ink hover:bg-paper-deep"
        >
          <span>Buka Rute Google Maps</span>
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,0.85fr)]">
        <iframe
          title={`Peta lokasi ${active.branch_name}`}
          src={osmUrl}
          className="h-64 w-full rounded-xl border border-line"
          loading="lazy"
        />
        <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
          {mappable.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => setSelectedId(b.id)}
              className={cn(
                'flex w-full items-start gap-2 rounded-xl border px-3 py-2.5 text-left transition-colors',
                b.id === active.id
                  ? 'border-forest-700 bg-forest-50/70 text-ink'
                  : 'border-line bg-paper/30 text-ink-soft hover:bg-paper/70',
              )}
            >
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-forest-700" aria-hidden="true" />
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-ink">
                  {b.org_name} · {b.branch_name}
                </p>
                <p className="truncate text-[11px] text-ink-mute">
                  {[b.district, b.city, b.province].filter(Boolean).join(', ') || b.address || '—'}
                </p>
              </div>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
