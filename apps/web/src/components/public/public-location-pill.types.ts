import type { GeoCoords, LocationSource } from '@/stores/public-preferences.store';

export interface PublicLocationPillProps {
  coords: GeoCoords | null;
  locationLabel: string | null;
  locationSource: LocationSource;
  locationAccuracyM: number | null;
  locating: boolean;
  onRequestGps: () => void;
  onSelectManual: (coords: GeoCoords, label: string) => void;
  onClear: () => void;
  tone?: 'default' | 'emergency';
  className?: string;
}
