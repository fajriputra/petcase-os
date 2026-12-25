import { Loader2 } from 'lucide-react';
import { BUTTON_SIZES, BUTTON_VARIANTS } from './button.constants';
import type { ButtonProps } from './button.types';
import { cn } from '@/lib/cn';

export type { ButtonProps, ButtonSize, ButtonVariant } from './button.types';

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  loadingText,
  iconLeft,
  iconRight,
  className = '',
  disabled,
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap rounded-lg font-medium transition-all duration-200 ease-out active:scale-[0.97] disabled:cursor-not-allowed disabled:active:scale-100',
        BUTTON_VARIANTS[variant],
        BUTTON_SIZES[size],
        className,
      )}
      {...props}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
      ) : (
        iconLeft
      )}
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        {loading && loadingText ? loadingText : children}
      </span>
      {!loading && iconRight}
    </button>
  );
}
