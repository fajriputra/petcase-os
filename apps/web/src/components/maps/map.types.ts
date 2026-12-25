export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface GeoBounds {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

export interface GeocodeSearchResult {
  label: string;
  sublabel: string;
  lat: number;
  lng: number;
  district: string | null;
  city: string | null;
  province: string | null;
  postal_code: string | null;
}

export interface ReverseGeocodeResult {
  lat: number;
  lng: number;
  label: string;
  district: string | null;
  city: string | null;
  province: string | null;
  postal_code: string | null;
  full_address: string | null;
}

export interface QuickCityPreset {
  readonly label: string;
  readonly areaLabel: string;
  readonly lat: number;
  readonly lng: number;
}

export interface LeafletTileLayerConfig {
  readonly url: string;
  readonly attribution: string;
  readonly maxZoom: number;
  readonly tileSize?: number;
  readonly zoomOffset?: number;
}

export interface LocationAbbreviationRule {
  readonly pattern: RegExp;
  readonly replacement: string;
}
