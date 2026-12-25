import type { BranchGalleryPhoto } from './public.types';

export interface BranchMediaGalleryDrawerProps {
  open: boolean;
  branchName: string;
  photos: BranchGalleryPhoto[];
  videoUrl?: string | null;
  onClose: () => void;
}
