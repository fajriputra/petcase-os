import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  output: 'standalone',
  distDir: process.env.NEXT_DIST_DIR || '.next',
  transpilePackages: ['@petcare/shared', '@petcare/types'],
};

export default nextConfig;
