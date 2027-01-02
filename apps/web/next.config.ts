import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  output: process.env.NEXT_OUTPUT_STANDALONE === 'false' ? undefined : 'standalone',
  distDir: process.env.NEXT_DIST_DIR || '.next',
  transpilePackages: ['@petcare/shared', '@petcare/types'],
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(self), microphone=(), geolocation=(self)',
          },
        ],
      },
    ];
  },
  async redirects() {
    return [
      { source: '/aplikasi', destination: '/app', permanent: true },
      { source: '/bantuan', destination: '/help', permanent: true },
      { source: '/hapus-akun', destination: '/account-deletion', permanent: true },
      { source: '/tentang', destination: '/about', permanent: true },
      {
        source: '/toko/:orgSlug/:branchCode',
        destination: '/stores/:orgSlug/:branchCode',
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
