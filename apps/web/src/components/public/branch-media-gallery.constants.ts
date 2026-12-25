import type { BranchGalleryCategory } from './public.types';

export const GALLERY_CATEGORY_LABELS: Readonly<Record<BranchGalleryCategory, string>> = {
  EXTERIOR: 'Tampak Depan',
  INTERIOR: 'Area Tunggu',
  GROOMING: 'Ruang Grooming',
  CLINIC: 'Ruang Klinik',
  HOTEL: 'Pet Hotel',
  PRODUCTS: 'Rak Produk',
  TEAM: 'Tim & Dokter',
};
