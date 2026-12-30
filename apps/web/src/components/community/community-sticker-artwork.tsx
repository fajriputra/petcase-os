'use client';

import { cn } from '@/lib/cn';
import {
  COMMUNITY_STICKER_MAP,
  COMMUNITY_STICKER_PACK_MAP,
} from './community.constants';
import type { CommunityStickerDef, CommunityStickerPack } from './community.types';

function StickerBackdropSvg({ pack, accent }: { pack: CommunityStickerPack; accent: string }) {
  if (pack === 'cat_cute') {
    return (
      <svg
        viewBox="0 0 120 120"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-25"
        aria-hidden="true"
      >
        <path d="M16 32 L30 8 L46 28 Z" fill={accent} />
        <path d="M104 32 L90 8 L74 28 Z" fill={accent} />
        <circle cx="20" cy="96" r="14" fill={accent} opacity="0.4" />
        <circle cx="102" cy="92" r="9" fill={accent} opacity="0.35" />
        <path
          d="M12 66 Q24 62 34 66 M86 66 Q96 62 108 66"
          stroke={accent}
          strokeWidth="2.5"
          strokeLinecap="round"
          fill="none"
        />
      </svg>
    );
  }
  if (pack === 'dog_happy') {
    return (
      <svg
        viewBox="0 0 120 120"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-25"
        aria-hidden="true"
      >
        <ellipse cx="18" cy="24" rx="12" ry="18" transform="rotate(-22 18 24)" fill={accent} />
        <ellipse cx="102" cy="24" rx="12" ry="18" transform="rotate(22 102 24)" fill={accent} />
        <circle cx="96" cy="96" r="7" fill={accent} opacity="0.5" />
        <circle cx="88" cy="86" r="4" fill={accent} opacity="0.5" />
        <circle cx="98" cy="83" r="4" fill={accent} opacity="0.5" />
        <circle cx="106" cy="88" r="4" fill={accent} opacity="0.5" />
        <circle cx="22" cy="92" r="11" fill={accent} opacity="0.35" />
      </svg>
    );
  }
  if (pack === 'clinic_care') {
    return (
      <svg
        viewBox="0 0 120 120"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-22"
        aria-hidden="true"
      >
        <rect x="86" y="14" width="8" height="22" rx="3" fill={accent} />
        <rect x="79" y="21" width="22" height="8" rx="3" fill={accent} />
        <circle cx="24" cy="26" r="10" fill={accent} opacity="0.4" />
        <path
          d="M14 96 C28 84 44 106 60 94 C76 82 92 104 108 92"
          stroke={accent}
          strokeWidth="3"
          strokeLinecap="round"
          fill="none"
          opacity="0.55"
        />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 120 120"
      className="pointer-events-none absolute inset-0 h-full w-full opacity-25"
      aria-hidden="true"
    >
      <ellipse cx="40" cy="14" rx="8" ry="20" transform="rotate(-10 40 14)" fill={accent} />
      <ellipse cx="80" cy="14" rx="8" ry="20" transform="rotate(10 80 14)" fill={accent} />
      <path
        d="M18 82 L21 90 L29 93 L21 96 L18 104 L15 96 L7 93 L15 90 Z"
        fill={accent}
        opacity="0.65"
      />
      <circle cx="98" cy="88" r="12" fill={accent} opacity="0.35" />
    </svg>
  );
}

export interface CommunityStickerCardProps {
  stickerId: string;
  sticker?: CommunityStickerDef;
  size?: 'sm' | 'md' | 'lg';
  interactive?: boolean;
  selected?: boolean;
  className?: string;
}

/**
 * Kartu ilustrasi Stiker Hewan Resmi Pawsnora berwarna hangat dengan dekorasi SVG per paket.
 */
export function CommunityStickerCard({
  stickerId,
  sticker,
  size = 'md',
  interactive = false,
  selected = false,
  className,
}: CommunityStickerCardProps) {
  const resolved = sticker ?? COMMUNITY_STICKER_MAP[stickerId];
  if (!resolved) {
    return (
      <div
        className={cn(
          'inline-flex items-center gap-1.5 rounded-xl border border-line bg-paper-deep px-3 py-2 text-xs font-medium text-ink-soft',
          className,
        )}
      >
        <span>🐾</span>
        <span>Stiker Pawsnora</span>
      </div>
    );
  }

  const theme = COMMUNITY_STICKER_PACK_MAP[resolved.pack];

  const sizeStyles = {
    sm: {
      box: 'w-[92px] rounded-xl p-2',
      circle: 'h-10 w-10 text-2xl',
      label: 'text-[10px] px-1.5 py-0.5',
    },
    md: {
      box: 'w-[116px] rounded-2xl p-2.5',
      circle: 'h-12 w-12 text-3xl',
      label: 'text-[11px] px-2 py-0.5',
    },
    lg: {
      box: 'w-[144px] rounded-2xl p-3',
      circle: 'h-16 w-16 text-4xl',
      label: 'text-xs px-2.5 py-0.5',
    },
  }[size];

  return (
    <div
      style={{
        background: `linear-gradient(155deg, ${theme.bgFrom} 0%, ${theme.bgTo} 100%)`,
        borderColor: selected ? theme.accent : theme.border,
      }}
      className={cn(
        'relative flex flex-col items-center justify-center gap-1.5 overflow-hidden border-2 text-center shadow-xs',
        sizeStyles.box,
        interactive && 'transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md active:scale-95',
        selected && 'ring-2 ring-forest-600/35 ring-offset-1',
        className,
      )}
    >
      <StickerBackdropSvg pack={resolved.pack} accent={theme.accent} />

      <div
        className={cn(
          'relative z-10 flex items-center justify-center rounded-full bg-white/90 shadow-xs ring-2 ring-white',
          sizeStyles.circle,
        )}
      >
        <span className="leading-none select-none" role="img" aria-label={resolved.label}>
          {resolved.emoji}
        </span>
      </div>

      <span
        style={{
          backgroundColor: 'rgba(255, 255, 255, 0.92)',
          color: theme.textColor,
          borderColor: theme.border,
        }}
        className={cn(
          'relative z-10 max-w-full truncate rounded-full border font-semibold leading-tight shadow-2xs',
          sizeStyles.label,
        )}
      >
        {resolved.label}
      </span>
    </div>
  );
}
