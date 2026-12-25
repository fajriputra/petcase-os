import type * as LeafletNs from 'leaflet';

let leafletPromise: Promise<typeof LeafletNs> | null = null;

/**
 * Memuat pustaka Leaflet secara dinamis hanya di peramban (aman terhadap SSR Next.js).
 */
export function loadLeaflet(): Promise<typeof LeafletNs> {
  if (!leafletPromise) {
    leafletPromise = import('leaflet');
  }
  return leafletPromise;
}
