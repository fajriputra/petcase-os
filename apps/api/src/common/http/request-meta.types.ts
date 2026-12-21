export interface RequestMetaContext {
  correlationId: string;
  ipAddress?: string;
  userAgent?: string;
  origin?: string;
  idempotencyKey?: string;
  cookieHeader?: string;
  csrfToken?: string;
  webhookSignature?: string;
  xenditCallbackToken?: string;
  biteshipSignature?: string;
  rawBody?: Buffer;
}
