export const INTEGRATION_PROVIDERS = [
  'MIDTRANS',
  'XENDIT',
  'WHATSAPP_CLOUD',
  'SMTP',
  'BITESHIP',
  'ACCOUNTING',
  'CUSTOM_WHATSAPP',
] as const;

export const WHATSAPP_ADAPTER_TYPES = [
  'WHATSAPP_CLOUD_OFFICIAL',
  'CUSTOM_WEBHOOK_GATEWAY',
] as const;

export const CHANNEL_CONNECTION_STATUSES = [
  'DISCONNECTED',
  'CONNECTING',
  'CONNECTED',
  'ERROR',
] as const;

export const NOTIFICATION_CHANNELS = ['IN_APP', 'EMAIL', 'WHATSAPP', 'SMS', 'PUSH'] as const;

export const REENGAGEMENT_SEGMENT_TYPES = [
  'INACTIVE',
  'VACCINE_DUE',
  'ALL',
  'INACTIVE_30D',
  'VACCINE_DUE_7D',
] as const;

export type CanonicalReengagementSegment = 'INACTIVE' | 'VACCINE_DUE' | 'ALL';

export const DISALLOWED_EXTERNAL_SOAP_TOKENS = [
  '{{subjective}}',
  '{{objective}}',
  '{{assessment}}',
  '{{plan}}',
  '{{diagnosis}}',
] as const;
