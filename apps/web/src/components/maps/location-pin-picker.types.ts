import type { GeoPoint, ReverseGeocodeResult } from './map.types';

export interface LocationPinPickerCanvasProps {
  value: GeoPoint | null;
  disabled?: boolean;
  heightClassName?: string;
  onSelect: (point: GeoPoint) => void;
}

export interface LocationPinPickerProps {
  value: GeoPoint | null;
  label?: string | null;
  onChange: (point: GeoPoint | null, resolved?: ReverseGeocodeResult | null) => void;
  disabled?: boolean;
  suggestedAddressQuery?: string;
  heightClassName?: string;
  allowClear?: boolean;
  title?: string;
  description?: string;
}
