import type { IndonesiaRegionValue } from './indonesia-region-fields.types';

export const EMPTY_INDONESIA_REGION: IndonesiaRegionValue = {
  province: '',
  city: '',
  district: '',
  subdistrict: '',
  postalCode: '',
  biteshipAreaId: '',
};

export const INDONESIA_REGION_PAGE_SIZE = 15;
export const INDONESIA_REGION_STALE_MS = 10 * 60_000;
