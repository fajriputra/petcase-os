import type { DrawerProps } from './drawer.types';

export const DRAWER_SIZE_CLASSES: Record<NonNullable<DrawerProps['size']>, string> = {
  md: 'md:max-w-xl',
  lg: 'md:max-w-2xl',
};
