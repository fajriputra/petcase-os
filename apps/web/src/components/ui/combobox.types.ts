import type { SelectOption } from './select.types';

export interface ComboboxProps {
  id?: string;
  name?: string;
  value?: string;
  options: readonly SelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  noOptionsText?: string;
  disabled?: boolean;
  invalid?: boolean;
  size?: 'sm' | 'md';
  align?: 'start' | 'center' | 'end';
  searchable?: boolean;
  className?: string;
  popoverClassName?: string;
  'aria-label'?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
  onValueChange?: (value: string) => void;
  onBlur?: () => void;
}
