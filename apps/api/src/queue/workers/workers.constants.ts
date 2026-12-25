export const WEBHOOK_HTTP_TIMEOUT_MS = 5_000;
export const WEBHOOK_CIRCUIT_BREAKER_THRESHOLD = 10;
export const WEBHOOK_BATCH_LIMIT = 50;

export const WHATSAPP_HTTP_TIMEOUT_MS = 5_000;
export const WHATSAPP_BATCH_LIMIT = 50;
export const WHATSAPP_QUIET_START_HOUR_WIB = 21;
export const WHATSAPP_QUIET_END_HOUR_WIB = 8;

export const FILE_SCAN_BATCH_LIMIT = 50;
export const CLAMAV_DEFAULT_PORT = 3310;
export const CLAMAV_TIMEOUT_MS = 5_000;
export const CLAMAV_MAX_SCAN_BYTES = 1024 * 1024; // 1 MB stream cap per scan probe

export const SAFE_FILE_MIME_TYPES = new Set<string>([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
]);

export const STOREFRONT_ORDER_UNPAID_EXPIRY_MINUTES = 60;
