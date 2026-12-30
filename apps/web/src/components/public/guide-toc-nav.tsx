'use client';

import { ListTree } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { RichTextHeadingItem } from '@/components/rich-text/rich-text.types';
import { cn } from '@/lib/cn';

export function GuideTocNav({ headings }: { headings: readonly RichTextHeadingItem[] }) {
  const [activeId, setActiveId] = useState<string>(headings[0]?.id ?? '');

  useEffect(() => {
    if (headings.length < 2 || typeof IntersectionObserver === 'undefined') return;

    const elements = headings
      .map((h) => document.getElementById(h.id))
      .filter((el): el is HTMLElement => Boolean(el));
    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target?.id) {
          setActiveId(visible[0].target.id);
        }
      },
      { rootMargin: '-90px 0px -65% 0px', threshold: 0.1 },
    );

    for (const el of elements) observer.observe(el);
    return () => observer.disconnect();
  }, [headings]);

  if (headings.length < 2) return null;

  return (
    <nav
      aria-label="Daftar Isi Artikel"
      className="rounded-2xl border border-line bg-white p-5"
    >
      <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-forest-800">
        <ListTree className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
        <span>Daftar Isi</span>
      </p>
      <ol className="mt-3 space-y-1.5 border-l border-line pl-3">
        {headings.map((item) => {
          const isActive = activeId === item.id;
          return (
            <li key={item.id} className={item.level === 3 ? 'pl-3' : undefined}>
              <a
                href={`#${item.id}`}
                onClick={() => setActiveId(item.id)}
                className={cn(
                  'block text-xs leading-snug transition-colors',
                  isActive
                    ? 'font-semibold text-forest-800'
                    : 'text-ink-soft hover:text-forest-700',
                )}
              >
                {item.text}
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
