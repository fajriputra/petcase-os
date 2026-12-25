import { SetMetadata } from '@nestjs/common';

export const META_PUBLIC_RATE_LIMIT = 'pawsnora:public_rate_limit';

export interface PublicRateLimitOptions {
  /** Prefix kunci Redis untuk memisahkan ember antar endpoint */
  keyPrefix: string;
  /** Jumlah maksimal permintaan per IP dalam satu jendela waktu */
  limit: number;
  /** Durasi jendela waktu dalam detik */
  windowSeconds: number;
}

export const PublicRateLimit = (options: PublicRateLimitOptions) =>
  SetMetadata(META_PUBLIC_RATE_LIMIT, options);
