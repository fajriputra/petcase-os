import type { GeoBounds, GeoPoint } from '@/components/maps/map.types';
import type { PublicDirectoryBranch } from './public.types';

export interface BranchInteractiveMapProps {
  branches: PublicDirectoryBranch[];
  userCoords?: GeoPoint | null;
  hasActiveAreaFilter?: boolean;
  onSearchArea?: (bounds: GeoBounds) => void;
  onResetArea?: () => void;
}

export interface BranchInteractiveMapCanvasProps {
  branches: PublicDirectoryBranch[];
  activeBranchId: string | null;
  userCoords?: GeoPoint | null;
  hasActiveAreaFilter?: boolean;
  onSelectBranch: (branchId: string) => void;
  onSearchArea?: (bounds: GeoBounds) => void;
  onResetArea?: () => void;
}

export interface BranchMapPreviewCardProps {
  branch: PublicDirectoryBranch;
  onClose?: () => void;
}

export interface BranchClusterBucket {
  id: string;
  lat: number;
  lng: number;
  branches: PublicDirectoryBranch[];
}
