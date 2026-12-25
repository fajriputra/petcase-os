import type { GeoCoords } from '@/stores/public-preferences.store';

export interface PublicLocationPickerDialogProps {
  open: boolean;
  coords: GeoCoords | null;
  locationLabel: string | null;
  locating: boolean;
  onClose: () => void;
  onRequestGps: () => void;
  onConfirmManual: (coords: GeoCoords, label: string) => void;
  onClear: () => void;
}
