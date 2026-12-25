import { parseWebEnv, type WebEnv } from '@petcare/shared';

let cachedEnv: WebEnv | null = null;

export function getWebEnv(): WebEnv {
  if (!cachedEnv) {
    cachedEnv = parseWebEnv({
      NEXT_PUBLIC_APP_NAME: process.env.NEXT_PUBLIC_APP_NAME,
      NEXT_PUBLIC_APP_ENV: process.env.NEXT_PUBLIC_APP_ENV,
      NEXT_PUBLIC_API_BASE_URL: process.env.NEXT_PUBLIC_API_BASE_URL,
      NEXT_PUBLIC_ADMIN_WHATSAPP_NUMBER: process.env.NEXT_PUBLIC_ADMIN_WHATSAPP_NUMBER,
      NEXT_PUBLIC_MAPTILER_API_KEY: process.env.NEXT_PUBLIC_MAPTILER_API_KEY,
      NEXT_PUBLIC_MAP_TILE_URL: process.env.NEXT_PUBLIC_MAP_TILE_URL,
      NEXT_PUBLIC_MAP_TILE_ATTRIBUTION: process.env.NEXT_PUBLIC_MAP_TILE_ATTRIBUTION,
    });
  }
  return cachedEnv;
}
