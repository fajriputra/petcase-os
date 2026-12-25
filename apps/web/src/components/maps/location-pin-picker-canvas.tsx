'use client';

import type * as LeafletNs from 'leaflet';
import { useEffect, useRef } from 'react';
import { cn } from '@/lib/cn';
import { loadLeaflet } from '@/lib/leaflet-loader';
import type { LocationPinPickerCanvasProps } from './location-pin-picker.types';
import {
  DEFAULT_INDONESIA_CENTER,
  DEFAULT_MAP_ZOOM,
  DEFAULT_PIN_ZOOM,
} from './map.constants';
import { createPickerPinIcon } from './map-marker-icons.utils';
import { resolveLeafletTileConfig } from './map-tile.utils';

/**
 * Kanvas peta interaktif Leaflet dengan pin yang dapat diklik atau diseret (draggable)
 * untuk menentukan titik koordinat secara akurat tanpa biaya lisensi peta berbayar.
 */
export function LocationPinPickerCanvas({
  value,
  disabled = false,
  heightClassName = 'h-[260px] sm:h-[300px]',
  onSelect,
}: LocationPinPickerCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletNs.Map | null>(null);
  const markerRef = useRef<LeafletNs.Marker | null>(null);
  const leafletRef = useRef<typeof LeafletNs | null>(null);
  const onSelectRef = useRef(onSelect);
  const disabledRef = useRef(disabled);

  onSelectRef.current = onSelect;
  disabledRef.current = disabled;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;

    void loadLeaflet().then((L) => {
      if (cancelled || !containerRef.current || mapRef.current) return;
      leafletRef.current = L;

      const initialLat = value?.lat ?? DEFAULT_INDONESIA_CENTER.lat;
      const initialLng = value?.lng ?? DEFAULT_INDONESIA_CENTER.lng;
      const initialZoom = value ? DEFAULT_PIN_ZOOM : DEFAULT_MAP_ZOOM;

      const map = L.map(containerRef.current, {
        center: [initialLat, initialLng],
        zoom: initialZoom,
        zoomControl: true,
        scrollWheelZoom: false,
      });

      const tileCfg = resolveLeafletTileConfig();
      L.tileLayer(tileCfg.url, {
        attribution: tileCfg.attribution,
        maxZoom: tileCfg.maxZoom,
        ...(tileCfg.tileSize ? { tileSize: tileCfg.tileSize } : {}),
        ...(tileCfg.zoomOffset !== undefined ? { zoomOffset: tileCfg.zoomOffset } : {}),
      }).addTo(map);

      if (value) {
        const marker = L.marker([value.lat, value.lng], {
          draggable: !disabledRef.current,
          icon: createPickerPinIcon(L),
        }).addTo(map);
        marker.on('dragend', () => {
          const pos = marker.getLatLng();
          onSelectRef.current({
            lat: Number(pos.lat.toFixed(6)),
            lng: Number(pos.lng.toFixed(6)),
          });
        });
        markerRef.current = marker;
      }

      map.on('click', (e: LeafletNs.LeafletMouseEvent) => {
        if (disabledRef.current) return;
        const next = {
          lat: Number(e.latlng.lat.toFixed(6)),
          lng: Number(e.latlng.lng.toFixed(6)),
        };
        onSelectRef.current(next);
      });

      mapRef.current = map;
      // Pastikan dimensi tile selalu segar saat muncul di dalam modal/drawer
      window.setTimeout(() => {
        map.invalidateSize();
      }, 120);
    });

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        mapRef.current?.invalidateSize();
      });
      resizeObserver.observe(container);
    }

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!map || !L) return;

    if (!value) {
      if (markerRef.current) {
        markerRef.current.remove();
        markerRef.current = null;
      }
      return;
    }

    if (!markerRef.current) {
      const marker = L.marker([value.lat, value.lng], {
        draggable: !disabled,
        icon: createPickerPinIcon(L),
      }).addTo(map);
      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        onSelectRef.current({
          lat: Number(pos.lat.toFixed(6)),
          lng: Number(pos.lng.toFixed(6)),
        });
      });
      markerRef.current = marker;
    } else {
      markerRef.current.setLatLng([value.lat, value.lng]);
      if (disabled) {
        markerRef.current.dragging?.disable();
      } else {
        markerRef.current.dragging?.enable();
      }
    }

    const currentCenter = map.getCenter();
    const movedFar =
      Math.abs(currentCenter.lat - value.lat) > 0.002 ||
      Math.abs(currentCenter.lng - value.lng) > 0.002;
    if (movedFar) {
      map.flyTo([value.lat, value.lng], Math.max(map.getZoom(), DEFAULT_PIN_ZOOM), {
        duration: 0.45,
      });
    }
  }, [value, disabled]);

  return (
    <div
      className={cn(
        'relative w-full overflow-hidden rounded-xl border border-line bg-paper',
        heightClassName,
      )}
    >
      <div ref={containerRef} className="h-full w-full" />
      {!disabled && (
        <div className="pointer-events-none absolute bottom-2.5 left-2.5 z-[400] rounded-lg bg-white/95 px-2.5 py-1 text-[11px] font-medium text-ink shadow-xs backdrop-blur-xs">
          Ketuk peta atau seret pin untuk menyetel titik lokasi persis
        </div>
      )}
    </div>
  );
}
