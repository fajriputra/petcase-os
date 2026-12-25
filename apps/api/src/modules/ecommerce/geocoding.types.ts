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
