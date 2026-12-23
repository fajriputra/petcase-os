'use client';

import { useCallback, useEffect, useState } from 'react';
import { type GeoCoords, usePublicPreferencesStore } from '@/stores/public-preferences.store';
import { toast } from '@/stores/toast.store';

const GPS_STALE_MS = 10 * 60 * 1000;

/**
 * Hook lokasi GPS persisten lintas halaman & reload.
 * Jika izin geolocation di peramban sudah "granted", koordinat otomatis aktif/disegarkan tanpa perlu klik tombol lagi.
 */
export function useAutoGpsLocation() {
  const coords = usePublicPreferencesStore((s) => s.coords);
  const gpsEnabled = usePublicPreferencesStore((s) => s.gpsEnabled);
  const gpsUpdatedAt = usePublicPreferencesStore((s) => s.gpsUpdatedAt);
  const setCoords = usePublicPreferencesStore((s) => s.setCoords);
  const clearGps = usePublicPreferencesStore((s) => s.clearGps);
  const [locating, setLocating] = useState(false);

  const readPositionSilent = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      () => {
        // Diam saat refresh latar belakang gagal sementara (tetap pakai koordinat tersimpan jika ada)
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300_000 },
    );
  }, [setCoords]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;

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
          } else if (status.state === 'denied' && gpsEnabled) {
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
  }, [coords, gpsEnabled, gpsUpdatedAt, readPositionSilent, clearGps]);

  const requestLocation = useCallback(
    (options?: { successMessage?: string; onDetected?: (coords: GeoCoords) => void }) => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        toast.error('Peramban tidak mendukung deteksi lokasi GPS.');
        return;
      }
      setLocating(true);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const next = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          setLocating(false);
          setCoords(next);
          toast.success(
            options?.successMessage ??
              'Lokasi GPS aktif. Daftar otomatis diurutkan dari jarak terdekat.',
          );
          options?.onDetected?.(next);
        },
        () => {
          setLocating(false);
          toast.error('Izin lokasi belum diberikan atau GPS belum aktif.');
        },
        { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 },
      );
    },
    [setCoords],
  );

  return {
    coords: gpsEnabled ? coords : null,
    gpsEnabled,
    locating,
    requestLocation,
    clearGps,
  };
}
