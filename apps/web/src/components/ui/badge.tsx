import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { formatEnumStringIfCode } from '@/lib/format';
import { BADGE_TONES, type BadgeTone } from './badge.constants';

function cleanBadgeChildren(children: ReactNode): ReactNode {
  if (typeof children === 'string') {
    return formatEnumStringIfCode(children);
  }
  if (Array.isArray(children)) {
    return children.map((child) =>
      typeof child === 'string' ? formatEnumStringIfCode(child) : child,
    );
  }
  return children;
}

export function Badge({
  tone = 'neutral',
  className,
  children,
}: {
  tone?: BadgeTone;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium',
        BADGE_TONES[tone],
        className,
      )}
    >
      {cleanBadgeChildren(children)}
    </span>
  );
}
