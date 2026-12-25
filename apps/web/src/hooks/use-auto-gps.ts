'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReverseGeocodeResult } from '@/components/maps/map.types';
import { apiRequest } from '@/lib/api-client';
import {
  type GeoCoords,
  usePublicPreferencesStore,
} from '@/stores/public-preferences.store';
import { toast } from '@/stores/toast.store';

const GPS_STALE_MS = 10 * 60 * 1000;
const HIGH_ACCURACY_REFINE_THRESHOLD_M = 250;

function isCoordinateFallbackLabel(label: string | null | undefined): boolean {
  if (!label) return true;
  const trimmed = label.trim();
  if (!trimmed) return true;
  return /^(?:(?:Koordinat|Pin)\s+)?-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?$/i.test(trimmed);
}

function isCoarseTouchDevice(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(pointer: coarse)').matches;
}

/**
 * Hook lokasi GPS dua tahap (Two-Stage GPS) + dukungan lokasi manual + reverse geocoding otomatis.
 * - Tahap 1: baca lokasi cepat (coarse) agar UI langsung responsif <1 detik.
 * - Tahap 2: pada perangkat mobile / akurasi rendah (>250m), sempurnakan diam-diam via `enableHighAccuracy: true`.
 * - Jika pengguna memilih lokasi manual lewat pin/pencarian alamat, refresh GPS latar tidak menimpanya.
 */
export function useAutoGpsLocation() {
  const coords = usePublicPreferencesStore((s) => s.coords);
  const gpsEnabled = usePublicPreferencesStore((s) => s.gpsEnabled);
  const gpsUpdatedAt = usePublicPreferencesStore((s) => s.gpsUpdatedAt);
  const locationSource = usePublicPreferencesStore((s) => s.locationSource);
  const locationLabel = usePublicPreferencesStore((s) => s.locationLabel);
  const locationAccuracyM = usePublicPreferencesStore((s) => s.locationAccuracyM);
  const setCoords = usePublicPreferencesStore((s) => s.setCoords);
  const setManualLocation = usePublicPreferencesStore((s) => s.setManualLocation);
  const setLocationLabel = usePublicPreferencesStore((s) => s.setLocationLabel);
  const clearGps = usePublicPreferencesStore((s) => s.clearGps);
  const [locating, setLocating] = useState(false);
  const resolvingKeyRef = useRef<string | null>(null);

  const refineHighAccuracySilent = useCallback(
    (initialAccuracyM: number) => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) return;
      if (!isCoarseTouchDevice() && initialAccuracyM <= HIGH_ACCURACY_REFINE_THRESHOLD_M) return;

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const latestSource = usePublicPreferencesStore.getState().locationSource;
          if (latestSource === 'manual') return;
          const acc = Number.isFinite(pos.coords.accuracy) ? Math.round(pos.coords.accuracy) : null;
          if (acc === null || acc < initialAccuracyM) {
            setCoords(
              { lat: pos.coords.latitude, lng: pos.coords.longitude },
              { accuracyM: acc },
            );
          }
        },
        () => {
          // Pertahankan hasil tahap 1 jika satelit GPS dalam ruangan timeout
        },
        { enableHighAccuracy: true, timeout: 12_000, maximumAge: 30_000 },
      );
    },
    [setCoords],
  );

  const readPositionSilent = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const latestSource = usePublicPreferencesStore.getState().locationSource;
        if (latestSource === 'manual') return;
        const acc = Number.isFinite(pos.coords.accuracy) ? Math.round(pos.coords.accuracy) : 1000;
        setCoords(
          { lat: pos.coords.latitude, lng: pos.coords.longitude },
          { accuracyM: acc },
        );
        refineHighAccuracySilent(acc);
      },
      () => {
        // Diam saat refresh latar belakang gagal sementara (tetap pakai koordinat tersimpan jika ada)
      },
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 300_000 },
    );
  }, [setCoords, refineHighAccuracySilent]);

  // Reverse-geocode otomatis bila koordinat aktif belum memiliki nama area yang terbaca manusia
  // (termasuk memperbaiki otomatis label fallback lama seperti "Koordinat -6.232, 106.729")
  useEffect(() => {
    if (!gpsEnabled || !coords) return;
    if (!isCoordinateFallbackLabel(locationLabel)) return;
    const key = `${coords.lat.toFixed(3)}:${coords.lng.toFixed(3)}`;
    if (resolvingKeyRef.current === key) return;
    resolvingKeyRef.current = key;

    let cancelled = false;
    void apiRequest<ReverseGeocodeResult>(
      `/public/geo/reverse?lat=${coords.lat}&lng=${coords.lng}`,
    )
      .then((res) => {
        if (!cancelled && res.data?.label && !isCoordinateFallbackLabel(res.data.label)) {
          setLocationLabel(res.data.label);
        }
      })
      .catch(() => {
        // biarkan fallback label default
      })
      .finally(() => {
        if (resolvingKeyRef.current === key) {
          resolvingKeyRef.current = null;
        }
      });

    return () => {
      cancelled = true;
    };
  }, [gpsEnabled, coords, locationLabel, setLocationLabel]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    // Jangan menimpa titik lokasi manual yang sengaja dipilih pengguna
    if (locationSource === 'manual') return;

    const isStale = !coords || !gpsUpdatedAt || Date.now() - gpsUpdatedAt > GPS_STALE_MS;

    if (navigator.permissions?.query) {
      let active = true;
      void navigator.permissions
        .query({ name: 'geolocation' })
        .then((status) => {
          if (!active) return;
          if (status.state === 'granted') {
            if (!gpsEnabled || isStale) {
              readPositionSilent();
            }
          } else if (status.state === 'denied' && gpsEnabled && locationSource === 'gps') {
            clearGps();
          }
        })
        .catch(() => {
          if (gpsEnabled && isStale) readPositionSilent();
        });
      return () => {
        active = false;
      };
    }

    if (gpsEnabled && isStale) {
      readPositionSilent();
    }
    return undefined;
  }, [coords, gpsEnabled, gpsUpdatedAt, locationSource, readPositionSilent, clearGps]);

  const requestLocation = useCallback(
    (options?: { successMessage?: string; onDetected?: (coords: GeoCoords) => void }) => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        toast.error('Peramban tidak mendukung deteksi lokasi GPS. Silakan pilih lokasi manual.');
        return;
      }
      setLocating(true);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const next = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          const acc = Number.isFinite(pos.coords.accuracy) ? Math.round(pos.coords.accuracy) : 1000;
          setLocating(false);
          setCoords(next, { accuracyM: acc });
          toast.success(
            options?.successMessage ??
              'Lokasi GPS aktif. Daftar otomatis diurutkan dari jarak terdekat.',
          );
          options?.onDetected?.(next);
          refineHighAccuracySilent(acc);
        },
        () => {
          setLocating(false);
          toast.error(
            'Izin lokasi belum diberikan atau GPS tidak tersedia. Gunakan "Ubah Lokasi" untuk memilih area manual.',
          );
        },
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 60_000 },
      );
    },
    [setCoords, refineHighAccuracySilent],
  );

  return {
    coords: gpsEnabled ? coords : null,
    gpsEnabled,
    locationSource: gpsEnabled ? locationSource : null,
    locationLabel: gpsEnabled ? locationLabel : null,
    locationAccuracyM: gpsEnabled ? locationAccuracyM : null,
    locating,
    requestLocation,
    setManualLocation,
    clearGps,
  };
}
