import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Pawsnora — Direktori Pet Care & Platform Klinik Hewan Indonesia',
    short_name: 'Pawsnora',
    description:
      'Temukan klinik hewan, IGD 24 jam, petshop, grooming & pet hotel terdekat dengan booking 24/7 dan ulasan terverifikasi.',
    start_url: '/',
    display: 'standalone',
    background_color: '#f7f5f0',
    theme_color: '#1b4332',
    lang: 'id',
    categories: ['lifestyle', 'medical', 'shopping', 'business'],
  };
}
