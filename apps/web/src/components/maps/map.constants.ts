import type { GeoPoint, QuickCityPreset } from './map.types';

export const DEFAULT_INDONESIA_CENTER: GeoPoint = {
  lat: -6.2088,
  lng: 106.8456,
};

export const DEFAULT_MAP_ZOOM = 13;
export const DEFAULT_PIN_ZOOM = 15;

export const LEAFLET_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

export const LEAFLET_TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors';

export const MAPTILER_TILE_ATTRIBUTION =
  '&copy; <a href="https://www.maptiler.com/copyright/" target="_blank" rel="noopener noreferrer">MapTiler</a> &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors';

export const GEOAPIFY_TILE_ATTRIBUTION =
  'Powered by <a href="https://www.geoapify.com/" target="_blank" rel="noopener noreferrer">Geoapify</a> | &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors';

export const QUICK_INDONESIA_CITIES: readonly QuickCityPreset[] = [
  {
    label: 'Jakarta Selatan',
    areaLabel: 'Jakarta Selatan, DKI Jakarta',
    lat: -6.2615,
    lng: 106.8106,
  },
  {
    label: 'Tangerang Selatan',
    areaLabel: 'Bintaro, Tangerang Selatan',
    lat: -6.2886,
    lng: 106.7179,
  },
  { label: 'Bandung', areaLabel: 'Dago, Kota Bandung', lat: -6.8898, lng: 107.6131 },
  { label: 'Surabaya', areaLabel: 'Gubeng, Kota Surabaya', lat: -7.2658, lng: 112.7521 },
  { label: 'Yogyakarta', areaLabel: 'Sleman, DI Yogyakarta', lat: -7.7689, lng: 110.3775 },
  { label: 'Semarang', areaLabel: 'Semarang Tengah, Kota Semarang', lat: -6.9825, lng: 110.4091 },
  { label: 'Denpasar', areaLabel: 'Denpasar, Bali', lat: -8.6705, lng: 115.2126 },
  { label: 'Medan', areaLabel: 'Medan Baru, Kota Medan', lat: 3.5752, lng: 98.6596 },
];
