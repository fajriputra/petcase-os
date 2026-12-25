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

export interface IndonesiaRegionFieldsProps {
  value: IndonesiaRegionValue;
  onChange: (next: IndonesiaRegionValue) => void;
  disabled?: boolean;
  showAreaQuickSearch?: boolean;
  idPrefix?: string;
}
