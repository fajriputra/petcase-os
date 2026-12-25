export interface ReverseGeocodeView {
  lat: number;
  lng: number;
  label: string;
  district: string | null;
  city: string | null;
  province: string | null;
  postal_code: string | null;
  full_address: string | null;
}

export interface GeocodeSearchItemView {
  label: string;
  sublabel: string;
  lat: number;
  lng: number;
  district: string | null;
  city: string | null;
  province: string | null;
  postal_code: string | null;
}

export interface NominatimAddressPayload {
  neighbourhood?: string;
  suburb?: string;
  quarter?: string;
  village?: string;
  city_district?: string;
  town?: string;
  city?: string;
  municipality?: string;
  county?: string;
  state_district?: string;
  state?: string;
  postcode?: string;
  road?: string;
}

export interface NominatimResponseItem {
  lat?: string;
  lon?: string;
  display_name?: string;
  name?: string;
  address?: NominatimAddressPayload;
}

export interface MapTilerContextItem {
  id?: string;
  text?: string;
  text_id?: string;
}

export interface MapTilerFeature {
  text?: string;
  text_id?: string;
  place_name?: string;
  place_name_id?: string;
  center?: [number, number];
  context?: MapTilerContextItem[];
}

export interface MapTilerGeocodingResponse {
  features?: MapTilerFeature[];
}

export interface PhotonFeatureProperties {
  name?: string;
  street?: string;
  housenumber?: string;
  district?: string;
  locality?: string;
  city?: string;
  county?: string;
  state?: string;
  postcode?: string;
  countrycode?: string;
}

export interface PhotonFeature {
  geometry?: { coordinates?: [number, number] };
  properties?: PhotonFeatureProperties;
}

export interface PhotonFeatureCollection {
  features?: PhotonFeature[];
}
