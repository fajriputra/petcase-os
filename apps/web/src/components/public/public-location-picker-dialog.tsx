'use client';

import { LocateFixed, LocateOff, MapPin, Navigation, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { LocationPinPicker } from '@/components/maps/location-pin-picker';
import { QUICK_INDONESIA_CITIES } from '@/components/maps/map.constants';
import type { GeoPoint } from '@/components/maps/map.types';
import { Button } from '@/components/ui/button';
import type { PublicLocationPickerDialogProps } from './public-location-picker-dialog.types';

/**
 * Dialog / Bottom-Sheet pemilih lokasi publik ala aplikasi modern:
 * - Soft primer penjelasan izin GPS sebelum memicu popup browser
 * - Pilihan cepat kota besar (fallback instan jika GPS ditolak)
 * - Pencarian alamat & geser pin langsung di peta Leaflet
 */
export function PublicLocationPickerDialog({
  open,
  coords,
  locationLabel,
  locating,
  onClose,
  onRequestGps,
  onConfirmManual,
  onClear,
}: PublicLocationPickerDialogProps) {
  const [draftPoint, setDraftPoint] = useState<GeoPoint | null>(coords);
  const [draftLabel, setDraftLabel] = useState<string>(locationLabel ?? '');
  const [hasEditedDraft, setHasEditedDraft] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) {
      setHasEditedDraft(false);
      return;
    }
    setDraftPoint(coords);
    setDraftLabel(locationLabel ?? '');
    setHasEditedDraft(false);
  }, [open, coords, locationLabel]);

  const activePoint = hasEditedDraft ? draftPoint : coords;
  const activeLabel = hasEditedDraft ? draftLabel : (locationLabel ?? '');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !mounted) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="public-location-dialog-title"
      className="fixed inset-0 z-[120] flex items-end justify-center bg-ink/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-line bg-white shadow-2xl sm:rounded-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <h2
              id="public-location-dialog-title"
              className="font-display text-lg font-medium text-ink"
            >
              Atur Lokasi Pencarian Anda
            </h2>
            <p className="text-xs text-ink-soft">
              Digunakan untuk mengurutkan klinik, IGD, dan petshop dari jarak terdekat.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pemilih lokasi"
            className="touch-press inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-mute transition-colors hover:bg-paper-deep hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Soft Permission Primer + Deteksi GPS Otomatis */}
          <div className="flex flex-col gap-3 rounded-xl border border-forest-600/25 bg-forest-50/60 p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <Navigation className="mt-0.5 h-4 w-4 shrink-0 text-forest-700" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-forest-900">
                  Deteksi otomatis dengan GPS perangkat
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-ink-soft">
                  Kami hanya memakai koordinat untuk menghitung estimasi jarak cabang terdekat.
                  Lokasi tidak pernah dibagikan ke pihak lain.
                </p>
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              loading={locating}
              iconLeft={<LocateFixed className="h-3.5 w-3.5" />}
              onClick={() => {
                onRequestGps();
                onClose();
              }}
            >
              Gunakan GPS
            </Button>
          </div>

          {/* Pilihan Cepat Kota Besar (Fallback Instan) */}
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-ink-mute">
              Atau pilih cepat area kota populer
            </p>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_INDONESIA_CITIES.map((city) => (
                <button
                  key={city.label}
                  type="button"
                  onClick={() => {
                    onConfirmManual({ lat: city.lat, lng: city.lng }, city.areaLabel);
                    onClose();
                  }}
                  className="touch-press inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-line-strong bg-white px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-forest-600 hover:bg-forest-50 hover:text-forest-800"
                >
                  <MapPin className="h-3 w-3 text-forest-700" aria-hidden="true" />
                  <span>{city.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Pencarian Alamat & Pin Peta Manual */}
          <LocationPinPicker
            value={activePoint}
            label={activeLabel}
            heightClassName="h-[220px] sm:h-[250px]"
            title="Cari Alamat atau Geser Pin Manual"
            description="Cocok bila GPS Wi-Fi laptop kurang akurat atau Anda ingin mencari klinik di sekitar rumah/kantor lain."
            onChange={(pt, resolved) => {
              setHasEditedDraft(true);
              setDraftPoint(pt);
              if (resolved?.label) {
                setDraftLabel(resolved.label);
              } else {
                setDraftLabel('');
              }
            }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-paper/50 px-5 py-3.5">
          <div>
            {coords && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                iconLeft={<LocateOff className="h-3.5 w-3.5" />}
                onClick={() => {
                  onClear();
                  onClose();
                }}
              >
                Matikan Lokasi
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" size="sm" variant="secondary" onClick={onClose}>
              Batal
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={!activePoint}
              onClick={() => {
                if (!activePoint) return;
                const finalLabel =
                  activeLabel.trim() ||
                  `Pin ${activePoint.lat.toFixed(3)}, ${activePoint.lng.toFixed(3)}`;
                onConfirmManual(activePoint, finalLabel);
                onClose();
              }}
            >
              Terapkan Lokasi
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
