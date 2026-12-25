import { describe, expect, it } from 'vitest';
import { resolveLeafletTileConfig } from '@/components/maps/map-tile.utils';

describe('map-tile.utils', () => {
  it('menggunakan fallback OpenStreetMap resmi tanpa CARTO saat env kosong', () => {
    const cfg = resolveLeafletTileConfig({
      tileUrl: '',
      tileAttribution: '',
      maptilerApiKey: '',
    });
    expect(cfg.url).toBe('https://tile.openstreetmap.org/{z}/{x}/{y}.png');
    expect(cfg.url).not.toContain('cartocdn');
    expect(cfg.maxZoom).toBe(19);
    expect(cfg.tileSize).toBeUndefined();
  });

  it('membentuk URL MapTiler Streets v2 Retina ketika MAPTILER_API_KEY terisi', () => {
    const cfg = resolveLeafletTileConfig({
      tileUrl: '',
      tileAttribution: '',
      maptilerApiKey: 'mt_demo_key_123',
    });
    expect(cfg.url).toBe(
      'https://api.maptiler.com/maps/streets-v2/{z}/{x}/{y}@2x.png?key=mt_demo_key_123',
    );
    expect(cfg.tileSize).toBe(512);
    expect(cfg.zoomOffset).toBe(-1);
    expect(cfg.maxZoom).toBe(20);
    expect(cfg.attribution).toContain('MapTiler');
  });

  it('memprioritaskan NEXT_PUBLIC_MAP_TILE_URL kustom (mis. Geoapify) di atas MapTiler key', () => {
    const cfg = resolveLeafletTileConfig({
      tileUrl: 'https://maps.geoapify.com/v1/tile/osm-bright/{z}/{x}/{y}.png?apiKey=abc',
      tileAttribution: '',
      maptilerApiKey: 'mt_demo_key_123',
    });
    expect(cfg.url).toContain('maps.geoapify.com');
    expect(cfg.attribution).toContain('Geoapify');
    expect(cfg.maxZoom).toBe(19);
  });
});
