import type { ButtonSize, ButtonVariant } from './button.types';

export const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-forest-700 text-white shadow-xs hover:bg-forest-800 active:bg-forest-900 disabled:bg-forest-700/50',
  secondary:
    'border border-line-strong bg-white text-ink shadow-xs hover:bg-paper-deep/80 active:bg-line/70 disabled:text-ink-mute',
  ghost: 'text-ink-soft hover:bg-paper-deep hover:text-ink disabled:text-ink-mute',
  danger: 'bg-danger-600 text-white shadow-xs hover:bg-danger-500 disabled:bg-danger-600/50',
};

export const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: 'h-9 gap-1.5 px-3 text-[13px]',
  md: 'h-10 gap-2 px-4 text-sm',
  lg: 'h-11 gap-2 px-5 text-[15px]',
};
