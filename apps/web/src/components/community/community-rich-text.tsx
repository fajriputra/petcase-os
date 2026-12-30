'use client';

import Link from 'next/link';
import { Fragment } from 'react';
import { cn } from '@/lib/cn';
import { tokenizeCommunityText } from './community.utils';

export interface CommunityRichTextProps {
  text: string;
  onHashtagClick?: (tag: string) => void;
  className?: string;
}

/**
 * Merender teks caption/komentar dengan tautan otomatis `#hashtag` (filter feed)
 * dan `@mention` (profil `/community/u/[handle]`).
 */
export function CommunityRichText({ text, onHashtagClick, className }: CommunityRichTextProps) {
  if (!text) return null;
  const tokens = tokenizeCommunityText(text);

  return (
    <p className={cn('whitespace-pre-wrap break-words text-sm leading-relaxed text-ink', className)}>
      {tokens.map((token, index) => {
        if (token.kind === 'mention') {
          return (
            <Link
              key={`${index}-${token.raw}`}
              href={`/community/u/${encodeURIComponent(token.value)}`}
              className="font-semibold text-forest-700 hover:text-forest-800 hover:underline"
            >
              {token.raw}
            </Link>
          );
        }

        if (token.kind === 'hashtag') {
          if (onHashtagClick) {
            return (
              <button
                key={`${index}-${token.raw}`}
                type="button"
                onClick={() => onHashtagClick(token.value)}
                className="font-semibold text-clay-600 hover:text-clay-500 hover:underline"
              >
                {token.raw}
              </button>
            );
          }
          return (
            <Link
              key={`${index}-${token.raw}`}
              href={`/community?tag=${encodeURIComponent(token.value)}`}
              className="font-semibold text-clay-600 hover:text-clay-500 hover:underline"
            >
              {token.raw}
            </Link>
          );
        }

        return <Fragment key={index}>{token.raw}</Fragment>;
      })}
    </p>
  );
}
