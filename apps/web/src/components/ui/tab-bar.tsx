'use client';

import { cn } from '@/lib/cn';
import type { TabBarProps } from './tab-bar.types';

export type { TabBarProps, TabItem } from './tab-bar.types';

/**
 * Navigasi tab modern dengan pil aktif halus dan gulir horizontal responsif di layar kecil.
 */
export function TabBar<T extends string>({ tabs, activeTab, onChange }: TabBarProps<T>) {
  return (
    <div
      role="tablist"
      className="no-scrollbar flex items-center gap-1.5 overflow-x-auto rounded-xl border border-line/80 bg-paper-deep/60 p-1.5"
    >
      {tabs.map((tab) => {
        const active = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.id)}
            className={cn(
              'touch-press shrink-0 whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-medium transition-all duration-200',
              active
                ? 'bg-white text-forest-800 shadow-xs ring-1 ring-line/80'
                : 'text-ink-soft hover:bg-white/60 hover:text-ink',
            )}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
