import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AppProviders } from '@/providers/app-providers';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'PetCare OS',
    template: '%s · PetCare OS',
  },
  description:
    'Sistem operasional untuk petshop, grooming, boarding, praktik dokter hewan, klinik, dan rumah sakit hewan.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id">
      <body>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
