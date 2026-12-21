import type { ReactNode } from 'react';

export interface FormPageLayoutProps {
  backHref: string;
  backLabel?: string;
  title?: string;
  description?: string;
  children: ReactNode;
  maxWidthClass?: string;
}

export interface FormPageActionsProps {
  cancelHref: string;
  cancelLabel?: string;
  submitLabel?: string;
  loading?: boolean;
  disabled?: boolean;
  onCancel?: () => void;
}
