export type IndonesiaRegionLevel =
  | 'areas'
  | 'provinces'
  | 'cities'
  | 'districts'
  | 'subdistricts'
  | 'postal_codes';

export interface IndonesiaRegionValue {
  province: string;
  city: string;
  district: string;
  subdistrict: string;
  postalCode: string;
  biteshipAreaId: string;
}

export interface IndonesiaAreaSearchItem {
  area_id: string | null;
  province: string;
  city: string;
  district: string;
  subdistrict: string | null;
  postal_code: string | null;
  label: string;
  source: 'BITESHIP' | 'MASTER_ID';
}

export interface IndonesiaSubdistrictItem {
  name: string;
  postal_code: string;
}

export interface IndonesiaPostalCodeItem {
  postal_code: string;
  label: string;
  subdistrict: string;
  district: string;
  city: string;
  province: string;
}

export interface IndonesiaRegionPageData<TItem> {
  level: IndonesiaRegionLevel;
  source?: 'BITESHIP' | 'MASTER_ID';
  items: TItem[];
}

export interface UseIndonesiaRegionInfiniteParams {
  level: IndonesiaRegionLevel;
  province?: string;
  city?: string;
  district?: string;
  subdistrict?: string;
  enabled: boolean;
  pageSize?: number;
}

export interface IndonesiaRegionFieldsProps {
  value: IndonesiaRegionValue;
  onChange: (next: IndonesiaRegionValue) => void;
  disabled?: boolean;
  showAreaQuickSearch?: boolean;
  idPrefix?: string;
}
