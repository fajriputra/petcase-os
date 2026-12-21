import type { ToastTone } from '@/stores/toast.store';

export const TOAST_BOX_STYLES: Record<ToastTone, string> = {
  ok: 'border-ok-600/30',
  danger: 'border-danger-500/40',
  info: 'border-forest-600/30',
};
