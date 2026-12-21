export type AlertTone = 'danger' | 'ok' | 'info' | 'warn';

export const ALERT_BOX_STYLES: Record<AlertTone, string> = {
  danger: 'border-danger-500/40 bg-danger-50 text-danger-600',
  ok: 'border-ok-600/30 bg-ok-50 text-ok-600',
  info: 'border-forest-600/25 bg-forest-50 text-forest-800',
  warn: 'border-warn-600/30 bg-warn-50 text-warn-600',
};
