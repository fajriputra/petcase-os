import type { RevealVariant } from './motion.types';

export const REVEAL_HIDDEN_CLASSES: Readonly<Record<RevealVariant, string>> = {
  up: 'opacity-0 translate-y-4',
  fade: 'opacity-0',
  scale: 'opacity-0 scale-[0.97] translate-y-2',
};

export const REVEAL_VISIBLE_CLASSES = 'opacity-100 translate-y-0 scale-100';
