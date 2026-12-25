'use client';

import type * as LeafletNs from 'leaflet';
import { LocateFixed, RotateCcw, Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { DEFAULT_INDONESIA_CENTER, DEFAULT_MAP_ZOOM } from '@/components/maps/map.constants';
import {
  createBranchPinIcon,
  createClusterPinIcon,
  createUserPulseIcon,
} from '@/components/maps/map-marker-icons.utils';
import { resolveLeafletTileConfig } from '@/components/maps/map-tile.utils';
import { loadLeaflet } from '@/lib/leaflet-loader';
import type { BranchInteractiveMapCanvasProps } from './branch-interactive-map.types';
import { clusterBranchesByZoom } from './branch-interactive-map.utils';
import { BranchMapPreviewCard } from './branch-map-preview-card';

/**
 * Kanvas peta interaktif Multi-Pin Leaflet:
 * - Titik biru berdenyut untuk posisi pengguna (GPS/Manual)
 * - Seluruh pin cabang tampil serentak (IGD merah, Unggulan amber, Reguler hijau, Cluster otomatis)
 * - Kartu preview mengambang saat pin diklik + tombol "Cari di area peta ini"
 */
export function BranchInteractiveMapCanvas({
  branches,
  activeBranchId,
  userCoords,
  hasActiveAreaFilter = false,
  onSelectBranch,
  onSearchArea,
  onResetArea,
}: BranchInteractiveMapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletNs.Map | null>(null);
  const leafletRef = useRef<typeof LeafletNs | null>(null);
  const markersLayerRef = useRef<LeafletNs.LayerGroup | null>(null);
  const userMarkerRef = useRef<LeafletNs.Marker | null>(null);
  const lastFittedKeyRef = useRef<string>('');
  const programmaticMoveRef = useRef(false);
  const onSelectRef = useRef(onSelectBranch);
  onSelectRef.current = onSelectBranch;

  const [mapReady, setMapReady] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(DEFAULT_MAP_ZOOM);
  const [viewportMoved, setViewportMoved] = useState(false);
  const [showPreview, setShowPreview] = useState(true);

  const activeBranch = branches.find((b) => b.id === activeBranchId) ?? branches[0] ?? null;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    let invalidateTimer: number | null = null;
    void loadLeaflet().then((L) => {
      if (cancelled || !containerRef.current || mapRef.current) return;
      leafletRef.current = L;

      const first = branches[0];
      const initLat =
        userCoords?.lat ?? (first ? Number(first.latitude) : DEFAULT_INDONESIA_CENTER.lat);
      const initLng =
        userCoords?.lng ?? (first ? Number(first.longitude) : DEFAULT_INDONESIA_CENTER.lng);

      const map = L.map(containerRef.current, {
        center: [initLat, initLng],
        zoom: DEFAULT_MAP_ZOOM,
        minZoom: 4,
        maxZoom: 20,
        zoomControl: true,
        scrollWheelZoom: true,
        touchZoom: true,
        doubleClickZoom: true,
      });

      map.attributionControl?.setPrefix(false);

      const tileCfg = resolveLeafletTileConfig();
      L.tileLayer(tileCfg.url, {
        attribution: tileCfg.attribution,
        maxZoom: tileCfg.maxZoom,
        ...(tileCfg.tileSize ? { tileSize: tileCfg.tileSize } : {}),
        ...(tileCfg.zoomOffset !== undefined ? { zoomOffset: tileCfg.zoomOffset } : {}),
      }).addTo(map);

      markersLayerRef.current = L.layerGroup().addTo(map);

      map.on('zoomend', () => {
        setZoomLevel(map.getZoom());
        if (!programmaticMoveRef.current) {
          setViewportMoved(true);
        }
      });

      map.on('moveend', () => {
        if (programmaticMoveRef.current) {
          programmaticMoveRef.current = false;
          return;
        }
        setViewportMoved(true);
      });

      mapRef.current = map;
      setMapReady(true);
      invalidateTimer = window.setTimeout(() => {
        if (!cancelled && mapRef.current === map && containerRef.current?.isConnected) {
          map.invalidateSize();
        }
      }, 120);
    });

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        if (!cancelled && mapRef.current && container.isConnected) {
          mapRef.current.invalidateSize();
        }
      });
      resizeObserver.observe(container);
    }

    return () => {
      cancelled = true;
      if (invalidateTimer !== null) {
        window.clearTimeout(invalidateTimer);
        invalidateTimer = null;
      }
      resizeObserver?.disconnect();
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markersLayerRef.current = null;
        userMarkerRef.current = null;
        lastFittedKeyRef.current = '';
      }
      setMapReady(false);
    };
  }, []);

  // Sinkronkan titik biru posisi pengguna
  useEffect(() => {
    if (!mapReady) return;
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!map || !L) return;

    if (!userCoords) {
      if (userMarkerRef.current) {
        userMarkerRef.current.remove();
        userMarkerRef.current = null;
      }
      return;
    }

    if (!userMarkerRef.current) {
      userMarkerRef.current = L.marker([userCoords.lat, userCoords.lng], {
        icon: createUserPulseIcon(L),
        zIndexOffset: 800,
        interactive: false,
      }).addTo(map);
    } else {
      userMarkerRef.current.setLatLng([userCoords.lat, userCoords.lng]);
    }
  }, [mapReady, userCoords]);

  // Render ulang seluruh pin cabang (dengan clustering ringan saat zoom jauh)
  useEffect(() => {
    if (!mapReady) return;
    const map = mapRef.current;
    const L = leafletRef.current;
    const layer = markersLayerRef.current;
    if (!map || !L || !layer) return;

    layer.clearLayers();
    const buckets = clusterBranchesByZoom(branches, zoomLevel, activeBranchId);

    for (const bucket of buckets) {
      if (bucket.branches.length > 1) {
        const clusterMarker = L.marker([bucket.lat, bucket.lng], {
          icon: createClusterPinIcon(L, bucket.branches.length),
          zIndexOffset: 300,
        }).addTo(layer);

        clusterMarker.on('click', () => {
          programmaticMoveRef.current = true;
          map.flyTo([bucket.lat, bucket.lng], Math.min(map.getZoom() + 2, 16), {
            duration: 0.4,
          });
        });
        continue;
      }

      const branch = bucket.branches[0];
      if (!branch) continue;
      const isSelected = branch.id === activeBranchId;
      const variant = isSelected
        ? 'selected'
        : branch.is_emergency_ready
          ? 'emergency'
          : branch.is_featured
            ? 'featured'
            : 'default';

      const marker = L.marker([bucket.lat, bucket.lng], {
        icon: createBranchPinIcon(L, { variant }),
        zIndexOffset: isSelected ? 600 : branch.is_emergency_ready ? 400 : 200,
      }).addTo(layer);

      marker.on('click', () => {
        setShowPreview(true);
        onSelectRef.current(branch.id);
      });
    }

    // Fit bounds otomatis setiap kali himpunan cabang atau lokasi pengguna berubah akibat filter/kota baru
    const fitKey = `${branches.map((b) => b.id).join(',')}|${userCoords ? `${userCoords.lat.toFixed(3)},${userCoords.lng.toFixed(3)}` : ''}`;
    if (lastFittedKeyRef.current !== fitKey && branches.length > 0 && !hasActiveAreaFilter) {
      const points: [number, number][] = branches.map((b) => [
        Number(b.latitude),
        Number(b.longitude),
      ]);
      if (userCoords) {
        points.push([userCoords.lat, userCoords.lng]);
      }
      if (points.length === 1 && points[0]) {
        programmaticMoveRef.current = true;
        map.setView(points[0], 14);
      } else if (points.length > 1) {
        programmaticMoveRef.current = true;
        map.fitBounds(L.latLngBounds(points), { padding: [44, 44], maxZoom: 14 });
      }
      lastFittedKeyRef.current = fitKey;
    }
  }, [mapReady, branches, activeBranchId, zoomLevel, userCoords, hasActiveAreaFilter]);

  // Terbang halus ke pin cabang saat dipilih dari daftar sebelah kanan
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !activeBranch) return;
    const lat = Number(activeBranch.latitude);
    const lng = Number(activeBranch.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

    const currentBounds = map.getBounds();
    if (!currentBounds.contains([lat, lng])) {
      programmaticMoveRef.current = true;
      map.flyTo([lat, lng], Math.max(map.getZoom(), 13), { duration: 0.45 });
    }
  }, [activeBranch]);

  const handleSearchCurrentArea = () => {
    const map = mapRef.current;
    if (!map || !onSearchArea) return;
    const b = map.getBounds();
    setViewportMoved(false);
    onSearchArea({
      minLat: Number(b.getSouth().toFixed(5)),
      maxLat: Number(b.getNorth().toFixed(5)),
      minLng: Number(b.getWest().toFixed(5)),
      maxLng: Number(b.getEast().toFixed(5)),
    });
  };

  const handleFocusUser = () => {
    const map = mapRef.current;
    if (!map || !userCoords) return;
    programmaticMoveRef.current = true;
    map.flyTo([userCoords.lat, userCoords.lng], 14, { duration: 0.45 });
  };

  return (
    <div className="relative isolate z-0 h-[340px] w-full overflow-hidden rounded-xl border border-line bg-paper sm:h-[380px] lg:h-[430px]">
      <div ref={containerRef} className="relative z-0 h-full w-full" />

      {/* Tombol mengambang "Cari di area peta ini" & "Reset Area" (terkunci di dalam stacking context peta) */}
      <div className="pointer-events-none absolute left-12 right-3 top-3 z-10 flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          {onSearchArea && viewportMoved && (
            <button
              type="button"
              onClick={handleSearchCurrentArea}
              className="touch-press inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-forest-700 bg-forest-700 px-3.5 py-1.5 text-xs font-medium text-white shadow-md transition-colors hover:bg-forest-800"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Cari di area peta ini</span>
            </button>
          )}
          {hasActiveAreaFilter && onResetArea && (
            <button
              type="button"
              onClick={() => {
                setViewportMoved(false);
                lastFittedKeyRef.current = '';
                onResetArea();
              }}
              className="touch-press inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-line-strong bg-white/95 px-3 py-1.5 text-xs font-medium text-ink shadow-md hover:bg-paper-deep"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset Area Peta</span>
            </button>
          )}
        </div>

        {userCoords && (
          <button
            type="button"
            onClick={handleFocusUser}
            title="Fokus ke lokasi saya"
            aria-label="Fokus ke lokasi saya"
            className="pointer-events-auto touch-press inline-flex h-8 w-8 items-center justify-center rounded-full border border-line-strong bg-white/95 text-forest-700 shadow-md hover:bg-forest-50"
          >
            <LocateFixed className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Kartu Preview Mengambang cabang aktif */}
      {showPreview && activeBranch && (
        <BranchMapPreviewCard branch={activeBranch} onClose={() => setShowPreview(false)} />
      )}
    </div>
  );
}
