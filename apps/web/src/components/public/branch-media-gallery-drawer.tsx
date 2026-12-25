'use client';

import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { BranchMediaGallery } from './branch-media-gallery';
import type { BranchMediaGalleryDrawerProps } from './branch-media-gallery-drawer.types';

export type { BranchMediaGalleryDrawerProps } from './branch-media-gallery-drawer.types';

/**
 * Floating Drawer Full-Y untuk menampilkan Galeri Foto & Video Profil cabang
 * agar halaman toko tetap ringkas dan pengunjung tetap fokus pada katalog & form belanja/booking.
 */
export function BranchMediaGalleryDrawer({
  open,
  branchName,
  photos,
  videoUrl,
  onClose,
}: BranchMediaGalleryDrawerProps) {
  const parts: string[] = [];
  if (photos.length > 0) parts.push(`${photos.length} foto fasilitas`);
  if (videoUrl) parts.push('1 video tur lokasi');

  return (
    <Drawer
      open={open}
      size="lg"
      title={`Galeri & Video — ${branchName}`}
      description={
        parts.length > 0
          ? `Menampilkan ${parts.join(' dan ')}. Klik foto untuk melihat pratinjau penuh.`
          : 'Dokumentasi fasilitas cabang.'
      }
      onClose={onClose}
      footer={
        <Button type="button" variant="secondary" onClick={onClose}>
          Tutup Galeri
        </Button>
      }
    >
      <BranchMediaGallery branchName={branchName} photos={photos} videoUrl={videoUrl} embedded />
    </Drawer>
  );
}
