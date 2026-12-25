'use client';

import { ChevronDown, LocateFixed, MapPin } from 'lucide-react';
import { useState } from 'react';
import { shortenLocationLabel } from '@/components/maps/map-label.utils';
import { cn } from '@/lib/cn';
import { toast } from '@/stores/toast.store';
import { PublicLocationPickerDialog } from './public-location-picker-dialog';
import type { PublicLocationPillProps } from './public-location-pill.types';

/**
 * Location Pill ala Gojek / Halodoc yang menampilkan nama area terdeteksi ("Kemang, Jakarta Selatan")
 * dengan opsi sekali ketuk untuk mengganti lokasi manual, mencari alamat, atau memicu deteksi GPS.
 */
export function PublicLocationPill({
  coords,
  locationLabel,
  locationSource,
  locationAccuracyM,
  locating,
  onRequestGps,
  onSelectManual,
  onClear,
  tone = 'default',
  className,
}: PublicLocationPillProps) {
  const [open, setOpen] = useState(false);

  const fullLabel = coords
    ? (locationLabel ?? `Area ${coords.lat.toFixed(2)}, ${coords.lng.toFixed(2)}`)
    : 'Pilih lokasi Anda';
  const displayLabel = coords ? shortenLocationLabel(fullLabel) : fullLabel;

  const sourceHint = !coords
    ? 'Aktifkan GPS / pilih area'
    : locationSource === 'manual'
      ? 'Pin manual'
      : locationAccuracyM !== null && locationAccuracyM <= 150
        ? 'GPS akurat'
        : 'GPS aktif';

  return (
    <>
      <div className={cn('inline-flex max-w-full flex-wrap items-center gap-2', className)}>
        <button
          type="button"
          title={fullLabel}
          onClick={() => setOpen(true)}
          className={cn(
            'touch-press inline-flex max-w-full shrink-0 items-center gap-2 rounded-full border px-3.5 py-2 text-left text-xs transition-colors',
            coords
              ? tone === 'emergency'
                ? 'border-danger-500/40 bg-danger-50/70 text-danger-700 hover:bg-danger-50'
                : 'border-forest-600/40 bg-forest-50/75 text-forest-900 hover:bg-forest-50'
              : 'border-line-strong bg-white text-ink hover:border-forest-600 hover:bg-paper/60',
          )}
        >
          <MapPin
            className={cn(
              'h-3.5 w-3.5 shrink-0',
              tone === 'emergency' ? 'text-danger-600' : 'text-forest-700',
            )}
            aria-hidden="true"
          />
          <span className="min-w-0 max-w-[155px] truncate font-semibold sm:max-w-[195px]">
            {displayLabel}
          </span>
          <span className="hidden shrink-0 rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-medium text-ink-soft sm:inline">
            {sourceHint}
          </span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
        </button>

        {!coords && (
          <button
            type="button"
            disabled={locating}
            onClick={onRequestGps}
            className={cn(
              'touch-press inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-xs font-medium text-white transition-colors disabled:opacity-60',
              tone === 'emergency'
                ? 'bg-danger-600 hover:bg-danger-700'
                : 'bg-forest-700 hover:bg-forest-800',
            )}
          >
            <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{locating ? 'Mendeteksi…' : 'Deteksi GPS'}</span>
          </button>
        )}
      </div>

      <PublicLocationPickerDialog
        open={open}
        coords={coords}
        locationLabel={locationLabel}
        locating={locating}
        onClose={() => setOpen(false)}
        onRequestGps={onRequestGps}
        onConfirmManual={(nextCoords, label) => {
          onSelectManual(nextCoords, label);
          toast.success(`Lokasi pencarian diubah ke ${label}.`);
        }}
        onClear={() => {
          onClear();
          toast.success('Filter lokasi dinonaktifkan.');
        }}
      />
    </>
  );
}
