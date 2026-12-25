import { getWebEnv } from '@/lib/env';
import {
  GEOAPIFY_TILE_ATTRIBUTION,
  LEAFLET_TILE_ATTRIBUTION,
  LEAFLET_TILE_URL,
  MAPTILER_TILE_ATTRIBUTION,
} from './map.constants';
import type { LeafletTileLayerConfig } from './map.types';

function inferAttributionForTileUrl(tileUrl: string): string {
  const lower = tileUrl.toLowerCase();
  if (lower.includes('maptiler.com')) return MAPTILER_TILE_ATTRIBUTION;
  if (lower.includes('geoapify.com')) return GEOAPIFY_TILE_ATTRIBUTION;
  return LEAFLET_TILE_ATTRIBUTION;
}

/**
 * Menentukan konfigurasi tile peta Leaflet secara dinamis:
 * 1. Jika `NEXT_PUBLIC_MAP_TILE_URL` disetel → gunakan URL kustom (MapTiler / Geoapify / lainnya).
 * 2. Jika `NEXT_PUBLIC_MAPTILER_API_KEY` (atau `MAPTILER_API_KEY`) disetel → gunakan MapTiler Streets v2 Retina.
 * 3. Fallback bawaan → OpenStreetMap resmi (`tile.openstreetmap.org`) tanpa API key & bebas watermark.
 */
export function resolveLeafletTileConfig(override?: {
  tileUrl?: string;
  tileAttribution?: string;
  maptilerApiKey?: string;
}): LeafletTileLayerConfig {
  const env = override ? null : getWebEnv();
  const customUrl = (override?.tileUrl ?? env?.NEXT_PUBLIC_MAP_TILE_URL ?? '').trim();
  const customAttribution = (
    override?.tileAttribution ??
    env?.NEXT_PUBLIC_MAP_TILE_ATTRIBUTION ??
    ''
  ).trim();
  const maptilerKey = (
    override?.maptilerApiKey ??
    env?.NEXT_PUBLIC_MAPTILER_API_KEY ??
    ''
  ).trim();

  if (customUrl && /^https?:\/\//i.test(customUrl)) {
    const isMapTiler512 =
      customUrl.toLowerCase().includes('api.maptiler.com/maps/') &&
      !customUrl.toLowerCase().includes('/256/');
    return {
      url: customUrl,
      attribution: customAttribution || inferAttributionForTileUrl(customUrl),
      maxZoom: isMapTiler512 ? 20 : 19,
      ...(isMapTiler512 ? { tileSize: 512, zoomOffset: -1 } : {}),
    };
  }

  if (maptilerKey) {
    return {
      url: `https://api.maptiler.com/maps/streets-v2/{z}/{x}/{y}@2x.png?key=${encodeURIComponent(maptilerKey)}`,
      attribution: customAttribution || MAPTILER_TILE_ATTRIBUTION,
      maxZoom: 20,
      tileSize: 512,
      zoomOffset: -1,
    };
  }

  return {
    url: LEAFLET_TILE_URL,
    attribution: customAttribution || LEAFLET_TILE_ATTRIBUTION,
    maxZoom: 19,
  };
}
