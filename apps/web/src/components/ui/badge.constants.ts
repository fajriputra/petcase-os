export type BadgeTone = 'neutral' | 'ok' | 'warn' | 'danger' | 'forest' | 'ochre' | 'clay';

export const BADGE_TONES: Record<BadgeTone, string> = {
  neutral: 'bg-paper-deep text-ink-soft ring-1 ring-inset ring-line',
  ok: 'bg-ok-50 text-ok-600 ring-1 ring-inset ring-ok-600/20',
  warn: 'bg-warn-50 text-warn-600 ring-1 ring-inset ring-warn-600/20',
  ochre: 'bg-warn-50 text-warn-600 ring-1 ring-inset ring-warn-600/20',
  danger: 'bg-danger-50 text-danger-600 ring-1 ring-inset ring-danger-600/20',
  clay: 'bg-danger-50 text-danger-600 ring-1 ring-inset ring-danger-600/20',
  forest: 'bg-forest-50 text-forest-800 ring-1 ring-inset ring-forest-700/15',
};
